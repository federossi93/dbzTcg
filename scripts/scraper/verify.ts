import { access } from 'node:fs/promises'
import { join } from 'node:path'
import { prisma } from '../../src/lib/prisma'
import { BASE_URL, fetchHtml } from './http'
import { parseCardList } from './parsers/list'

export type SetReport = {
  code: string
  dichiarato: number | null
  voci: number
  presenti: number
  mancanti: string[]
  /**
   * Stampe FRONT nel database la cui `listedInSetId` punta a QUESTO set,
   * cioe quante stampe il database attribuisce a questo set. Va confrontato
   * con `voci` (quante la lista del sito ne dichiara): prima di
   * `listedInSetId` questo controllo era impossibile, perche l'unica
   * appartenenza registrata era quella della carta (`Card.setId`), non
   * quella della singola stampa.
   */
  attribuite: number
}

function listUrl(officialCategoryId: number): string {
  return `${BASE_URL}?search=true&category%5B0%5D=${officialCategoryId}`
}

/** Set che il sito rifiuta di elencare. Vedi la spec: non e un difetto nostro. */
export const NON_ENUMERABILI = new Set(['EVENT'])

/** Carte la cui pagina di dettaglio e in bianco sul sito. Verificate una a una. */
export const SENZA_DETTAGLIO_NOTE = new Set(['FP-022', 'FP-023'])

/** Carte presenti in lista ma prive di dati di dettaglio (pagina senza codice). */
export async function carteSenzaDettaglio(): Promise<string[]> {
  const orfane = await prisma.card.findMany({
    where: { faces: { none: {} } },
    select: { cardNo: true },
    orderBy: { cardNo: 'asc' },
  })
  return orfane.map((c) => c.cardNo)
}

/**
 * Il controllo di completezza deve arrivare fino al FILE, non fermarsi alla
 * riga. Un download fallito lascia `localPath` a null e la riga intatta:
 * fermandosi al database, un catalogo con mille immagini mancanti risulterebbe
 * completo.
 */
export async function verificaImmagini(): Promise<{ senzaPercorso: number; assentiSuDisco: string[] }> {
  const senzaPercorso = await prisma.cardImage.count({ where: { localPath: null } })
  const conPercorso = await prisma.cardImage.findMany({
    where: { localPath: { not: null } },
    select: { localPath: true },
  })

  const assentiSuDisco: string[] = []
  for (const i of conPercorso) {
    try {
      await access(join('public', i.localPath!.replace(/^\//, '')))
    } catch {
      assentiSuDisco.push(i.localPath!)
    }
  }

  return { senzaPercorso, assentiSuDisco }
}

export async function verify(opts: { fetchImpl?: typeof fetch; cacheDir?: string } = {}): Promise<SetReport[]> {
  const sets = await prisma.set.findMany({ orderBy: { code: 'asc' } })
  const report: SetReport[] = []

  for (const set of sets) {
    // verify e l'oracolo di completezza: non deve mai affermare la freschezza
    // del catalogo leggendo una cache che non ha lei stessa aggiornato.
    const parsed = parseCardList(
      await fetchHtml(listUrl(set.officialCategoryId), {
        cacheDir: opts.cacheDir,
        fetchImpl: opts.fetchImpl,
        maxAgeMs: 0,
      }),
    )
    const mancanti: string[] = []

    for (const entry of parsed.entries) {
      const trovata = await prisma.cardImage.findFirst({
        where: { side: entry.side, variant: entry.variant, card: { cardNo: entry.cardNo } },
        select: { id: true },
      })
      if (!trovata) mancanti.push(`${entry.cardNo}${entry.variant}`)
    }

    const attribuite = await prisma.cardImage.count({
      where: { side: 'FRONT', listedInSetId: set.id },
    })

    report.push({
      code: set.code,
      dichiarato: parsed.expectedCount,
      voci: parsed.entries.length,
      presenti: parsed.entries.length - mancanti.length,
      mancanti,
      attribuite,
    })
  }

  return report
}

/**
 * Valuta una riga del report: se e un set non enumerabile (esente), se il
 * parser ha estratto tutto cio che il sito dichiara, se l'attribuzione delle
 * stampe (`listedInSetId`) combacia con quanto la lista dichiara, e se la
 * riga nel suo complesso e un problema che deve contribuire all'exit code
 * non-zero. Estratta a parte perche sia il blocco CLI sotto sia i test
 * possano usare la STESSA logica, invece di duplicarla.
 */
export function valutaRiga(r: SetReport): {
  nonEnumerabile: boolean
  parserOk: boolean
  attribuzioneOk: boolean
  problema: boolean
} {
  const nonEnumerabile = NON_ENUMERABILI.has(r.code) && r.dichiarato === null && r.voci === 0
  const parserOk = nonEnumerabile || r.dichiarato === r.voci
  const attribuzioneOk = nonEnumerabile || r.attribuite === r.voci
  const problema = !nonEnumerabile && (r.mancanti.length > 0 || !parserOk || !attribuzioneOk)
  return { nonEnumerabile, parserOk, attribuzioneOk, problema }
}

if (process.argv[1]?.endsWith('verify.ts')) {
  verify()
    .then(async (righe) => {
      // Un set che il sito rifiuta di elencare (Release Event Pack) non e
      // «ok»: e non verificabile. L'esenzione e legata all'IDENTITA del set
      // (NON_ENUMERABILI), non alla forma del risultato: un parser rotto da
      // markup cambiato produce la stessa forma (dichiarato=null, voci=0)
      // per QUALUNQUE set, e non deve ottenere l'amnistia — deve fallire.
      const righeConStato = righe.map((r) => ({ r, ...valutaRiga(r) }))

      for (const { r, nonEnumerabile, parserOk, attribuzioneOk } of righeConStato) {
        const stato =
          nonEnumerabile ? 'SKIP' : r.mancanti.length === 0 && parserOk && attribuzioneOk ? 'ok  ' : 'DIFF'
        console.log(
          `${stato} ${r.code.padEnd(6)} dichiarate=${r.dichiarato ?? '-'} estratte=${r.voci} nel DB=${r.presenti} attribuite=${r.attribuite}`,
        )
        if (!parserOk) {
          console.log(`     il parser ha estratto ${r.voci} voci su ${r.dichiarato ?? '-'} dichiarate`)
        }
        if (!attribuzioneOk) {
          console.log(`     il DB attribuisce a questo set ${r.attribuite} stampe, la lista ne dichiara ${r.voci}`)
        }
        if (r.mancanti.length > 0) {
          const esempi = r.mancanti.slice(0, 5).join(', ')
          console.log(`     assenti dal DB: ${esempi}${r.mancanti.length > 5 ? ` e altre ${r.mancanti.length - 5}` : ''}`)
        }
      }

      // Il controllo sul database non basta: una riga con `localPath` valorizzato
      // puo comunque non avere il file sul disco, se il download e fallito dopo
      // l'aggiornamento della riga o il file e stato rimosso in seguito.
      const { senzaPercorso, assentiSuDisco } = await verificaImmagini()
      if (senzaPercorso === 0 && assentiSuDisco.length === 0) {
        console.log('\nTutte le immagini sono scaricate e presenti su disco.')
      } else {
        if (senzaPercorso > 0) {
          console.log(`\n${senzaPercorso} righe CardImage senza localPath (download non riuscito).`)
        }
        if (assentiSuDisco.length > 0) {
          const esempi = assentiSuDisco.slice(0, 5).join(', ')
          console.log(
            `${assentiSuDisco.length} immagini con localPath ma assenti su disco: ${esempi}` +
              `${assentiSuDisco.length > 5 ? ` e altre ${assentiSuDisco.length - 5}` : ''}`,
          )
        }
      }

      // Una carta senza alcuna faccia non ha dati di gioco: il sito serve per
      // lei un template vuoto. Conserva il `cardType` segnaposto, che NON e un
      // dato vero — va dichiarato, non lasciato passare per una carta normale.
      // Le due carte note (FP-022, FP-023) sono un limite documentato del
      // sito, verificato una a una: restano un avviso permanente, non un
      // errore. QUALUNQUE altra carta senza faccia e invece un fallimento
      // della pipeline di dettaglio (es. markup cambiato su tutte le carte)
      // e deve far fallire la corsa.
      const senzaDettaglio = await carteSenzaDettaglio()
      const senzaDettaglioNote = senzaDettaglio.filter((c) => SENZA_DETTAGLIO_NOTE.has(c))
      const senzaDettaglioInattesa = senzaDettaglio.filter((c) => !SENZA_DETTAGLIO_NOTE.has(c))
      if (senzaDettaglioNote.length > 0) {
        console.log(
          `\n${senzaDettaglioNote.length} carte senza dati di dettaglio, note e verificate ` +
            `(pagina vuota sul sito): ${senzaDettaglioNote.join(', ')}`,
        )
      }
      if (senzaDettaglioInattesa.length > 0) {
        console.log(
          `\n${senzaDettaglioInattesa.length} carte senza dati di dettaglio NON attese ` +
            `(possibile guasto del parser di dettaglio): ${senzaDettaglioInattesa.join(', ')}`,
        )
      }

      const problemi = righeConStato.filter((x) => x.problema).map((x) => x.r)
      const immaginiIncomplete = senzaPercorso > 0 || assentiSuDisco.length > 0
      const dettaglioIncompleto = senzaDettaglioInattesa.length > 0
      if (problemi.length === 0 && !immaginiIncomplete && !dettaglioIncompleto) {
        console.log('\nOgni voce di ogni lista ufficiale è presente nel database.')
      } else {
        if (problemi.length > 0) console.log(`\n${problemi.length} set con problemi.`)
        if (immaginiIncomplete) console.log('\nArchivio immagini incompleto: vedi sopra.')
        if (dettaglioIncompleto) console.log('\nCarte senza dettaglio non attese: vedi sopra.')
      }

      await prisma.$disconnect()
      if (problemi.length > 0 || immaginiIncomplete || dettaglioIncompleto) process.exit(1)
    })
    .catch(async (err) => {
      console.error(err)
      await prisma.$disconnect()
      process.exit(1)
    })
}
