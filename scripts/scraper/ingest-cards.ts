import { prisma } from '../../src/lib/prisma'
import { BASE_URL, fetchHtml, mapLimit, MAX_CONCURRENCY } from './http'
import { parseCardList } from './parsers/list'

export function resolveSetCode(cardNo: string, foundInSetCode: string, knownCodes: Set<string>): string {
  const prefix = cardNo.split('-')[0]
  return knownCodes.has(prefix) ? prefix : foundInSetCode
}

export function listUrl(officialCategoryId: number): string {
  return `${BASE_URL}?search=true&category%5B0%5D=${officialCategoryId}`
}

export async function ingestCards(
  opts: { cacheDir?: string; fetchImpl?: typeof fetch } = {},
): Promise<{ cards: number; images: number; anomalie: { setCode: string; motivo: string }[] }> {
  const sets = await prisma.set.findMany()
  if (sets.length === 0) throw new Error('nessun set nel database: esegui prima ingest-sets')

  const knownCodes = new Set(sets.map((s) => s.code))
  const idByCode = new Map(sets.map((s) => [s.code, s.id]))

  let cards = 0
  let images = 0

  const anomalie: { setCode: string; motivo: string }[] = []

  const liste = await mapLimit(sets, MAX_CONCURRENCY, async (set) => {
    try {
      // Pagina indice del set: deve essere riletta a ogni esecuzione, per
      // scoprire nuove carte aggiunte a un set gia esistente.
      return {
        set,
        parsed: parseCardList(
          await fetchHtml(listUrl(set.officialCategoryId), {
            cacheDir: opts.cacheDir,
            fetchImpl: opts.fetchImpl,
            maxAgeMs: 0,
          }),
        ),
      }
    } catch (err) {
      // Un set illeggibile non deve far perdere gli altri 27. `mapLimit` e
      // all-or-nothing, e `parseCardList` solleva sull'INTERA pagina se una
      // sola voce ha un nome file inatteso: senza questo catch, una carta
      // anomala in FB07 cancellerebbe il lavoro su tutti gli altri set.
      anomalie.push({ setCode: set.code, motivo: err instanceof Error ? err.message : String(err) })
      return null
    }
  })

  for (const voce of liste) {
    if (voce === null) continue
    const { set, parsed } = voce
    await prisma.set.update({
      where: { id: set.id },
      data: { expectedCardCount: parsed.expectedCount },
    })

    for (const [indice, entry] of parsed.entries.entries()) {
      const posizione = indice + 1
      const setCode = resolveSetCode(entry.cardNo, set.code, knownCodes)
      const setId = idByCode.get(setCode)!

      // `resolveSetCode` e deterministico: se una carta risulta ora nel set
      // sbagliato (es. scoperta prima come Promo, poi vista nel proprio set),
      // il riesecuzione deve poter correggere `setId`. `cardType` resta
      // intoccato: e la proprieta che il Task 8 (dettaglio) puo correggere,
      // non questa fase.
      const card = await prisma.card.upsert({
        where: { cardNo: entry.cardNo },
        create: { cardNo: entry.cardNo, setId, cardType: 'BATTLE' },
        update: { setId },
      })
      cards++

      // `listedInSetId` e il set la cui LISTA ha dichiarato questa stampa —
      // `set.id`, il set del ciclo esterno — e non e detto coincida con
      // `setId` sopra (il set d'appartenenza della carta, risolto dal
      // prefisso del cardNo). FB01-004 appartiene a FB01, ma i suoi alt-art
      // sono dichiarati dalla lista Promo: le due cose vanno tenute distinte.
      //
      // `posizione` e l'indice di QUESTA voce nella lista di `set` (1-based,
      // ordine di documento): la lista ufficiale e gia corretta cosi com'e
      // (mischia prefissi, mette una _p1 subito dopo la sua canonica) e non
      // va riordinata — va solo preservata. Scritto sia in create che in
      // update cosi una ri-esecuzione corregge le righe esistenti se il sito
      // ha cambiato l'ordine della lista.
      await prisma.cardImage.upsert({
        where: { cardId_side_variant: { cardId: card.id, side: entry.side, variant: entry.variant } },
        create: {
          cardId: card.id,
          side: entry.side,
          variant: entry.variant,
          sourceUrl: entry.sourceUrl,
          listedInSetId: set.id,
          posizione,
        },
        update: { sourceUrl: entry.sourceUrl, listedInSetId: set.id, posizione },
      })
      images++
    }
  }

  if (anomalie.length > 0) {
    console.warn(`\n${anomalie.length} set non elaborati:`)
    for (const a of anomalie) console.warn(`  ${a.setCode}: ${a.motivo}`)
  }

  return { cards, images, anomalie }
}

if (process.argv[1]?.endsWith('ingest-cards.ts')) {
  ingestCards()
    .then(async (r) => {
      console.log(`voci carta elaborate: ${r.cards}, immagini registrate: ${r.images}`)
      await prisma.$disconnect()
    })
    .catch(async (err) => {
      console.error(err)
      await prisma.$disconnect()
      process.exit(1)
    })
}
