import { prisma } from '../../src/lib/prisma'
import { BASE_URL, fetchHtml, mapLimit, MAX_CONCURRENCY } from './http'
import { parseCardDetail } from './parsers/detail'

function detailUrl(cardNo: string, variant = ''): string {
  const suffix = variant === '' ? '' : `&p=${variant}`
  return `${BASE_URL}detail.php?card_no=${encodeURIComponent(cardNo)}${suffix}`
}

/**
 * `upsert` non è atomico fra worker concorrenti. Due carte elaborate insieme
 * che introducono lo stesso trait o prodotto fanno perdere la corsa a una
 * delle due, che riceve P2002. A quel punto il record ESISTE: basta rileggerlo.
 * Senza questo, l'eccezione risale al try/catch per carta e scarta l'INTERA
 * carta — non solo il tratto — lasciandola senza facce, prodotti né immagini.
 */
async function trovaOCrea<T>(crea: () => Promise<T>, rileggi: () => Promise<T>): Promise<T> {
  try {
    return await crea()
  } catch (err) {
    if ((err as { code?: string }).code === 'P2002') return await rileggi()
    throw err
  }
}

export async function ingestDetails(
  opts: { cacheDir?: string } = {},
): Promise<{ cards: number; faces: number; anomalie: { cardNo: string; motivo: string }[] }> {
  const cards = await prisma.card.findMany({
    select: { id: true, cardNo: true, images: { select: { variant: true, side: true } } },
    orderBy: { cardNo: 'asc' },
  })

  let faces = 0
  const anomalie: { cardNo: string; motivo: string }[] = []

  await mapLimit(cards, MAX_CONCURRENCY, async (card) => {
   try {
    const detail = parseCardDetail(await fetchHtml(detailUrl(card.cardNo), { cacheDir: opts.cacheDir }))

    await prisma.card.update({
      where: { id: card.id },
      data: { rarity: detail.rarity, cardType: detail.cardType, obtainedFrom: detail.obtainedFrom },
    })

    for (const face of detail.faces) {
      const saved = await prisma.cardFace.upsert({
        where: { cardId_side: { cardId: card.id, side: face.side } },
        create: {
          cardId: card.id,
          side: face.side,
          name: face.name,
          color: face.color,
          cost: face.cost,
          specifiedCost: face.specifiedCost,
          power: face.power,
          comboPower: face.comboPower,
          skills: face.skills,
        },
        update: {
          name: face.name,
          color: face.color,
          cost: face.cost,
          specifiedCost: face.specifiedCost,
          power: face.power,
          comboPower: face.comboPower,
          skills: face.skills,
        },
      })
      faces++

      // Svuotare e ricreare i tratti di una faccia deve essere atomico: un
      // fallimento a meta ciclo (es. sul secondo trait su tre) non deve
      // lasciare la faccia con ZERO tratti invece dei suoi tratti originali.
      await prisma.$transaction(async (tx) => {
        await tx.faceTrait.deleteMany({ where: { faceId: saved.id } })
        for (const name of face.traits) {
          const trait = await trovaOCrea(
            () => tx.trait.upsert({ where: { name }, create: { name }, update: {} }),
            () => tx.trait.findUniqueOrThrow({ where: { name } }),
          )
          await tx.faceTrait.create({ data: { faceId: saved.id, traitId: trait.id } })
        }
      })
    }

    // Immagini del dettaglio: il fronte conferma la lista, il retro esiste solo qui.
    for (const img of detail.images) {
      await prisma.cardImage.upsert({
        where: { cardId_side_variant: { cardId: card.id, side: img.side, variant: '' } },
        create: { cardId: card.id, side: img.side, variant: '', sourceUrl: img.sourceUrl },
        update: { sourceUrl: img.sourceUrl },
      })
    }

    // Retro delle varianti alt-art: solo per le carte a doppia faccia.
    const isDoubleSided = detail.images.some((i) => i.side === 'BACK')
    if (!isDoubleSided) return

    const varianti = [...new Set(card.images.map((i) => i.variant))].filter((v) => v !== '')
    for (const variant of varianti) {
      const variantDetail = parseCardDetail(
        await fetchHtml(detailUrl(card.cardNo, variant), { cacheDir: opts.cacheDir }),
      )
      for (const img of variantDetail.images) {
        await prisma.cardImage.upsert({
          where: { cardId_side_variant: { cardId: card.id, side: img.side, variant } },
          create: { cardId: card.id, side: img.side, variant, sourceUrl: img.sourceUrl },
          update: { sourceUrl: img.sourceUrl },
        })
      }
    }
   } catch (err) {
    // Una singola carta anomala non deve far perdere il lavoro di tutte le
    // altre. `mapLimit` e all-or-nothing: senza questo catch, un tipo di
    // carta mai visto prima aborterebbe l'intera ingestione di ~2.500 carte
    // sollevando da `toCardType`. Meglio finire, e dire cosa non ha funzionato.
    anomalie.push({ cardNo: card.cardNo, motivo: err instanceof Error ? err.message : String(err) })
   }
  })

  return { cards: cards.length, faces, anomalie }
}

if (process.argv[1]?.endsWith('ingest-details.ts')) {
  ingestDetails()
    .then(async (r) => {
      console.log(`carte aggiornate: ${r.cards}, facce salvate: ${r.faces}`)
      if (r.anomalie.length > 0) {
        console.warn(`\n${r.anomalie.length} carte non elaborate:`)
        for (const a of r.anomalie) console.warn(`  ${a.cardNo}: ${a.motivo}`)
      }
      await prisma.$disconnect()
    })
    .catch(async (err) => {
      console.error(err)
      await prisma.$disconnect()
      process.exit(1)
    })
}
