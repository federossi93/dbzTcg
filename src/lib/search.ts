import type { Printing } from '@/lib/queries/cards'

/**
 * L'art alternativa è una carta fisica diversa dalla canonica: si possiede,
 * si scambia e si cerca per conto proprio. L'identità di "posseduta" è quindi
 * la STAMPA, non la carta. (Trasferita da collezione.ts, che la ri-esporta:
 * qui la usa `filtra`, e questo modulo deve restare importabile dal server —
 * collezione.ts è 'use client', e ogni export di un modulo client arriva al
 * server come riferimento, non come valore.)
 */
export const idStampa = (cardNo: string, variant: string) => `${cardNo}${variant}`

export type Filtri = {
  query: string
  colori: string[]
  tipi: string[]
  costi: number[]
  rarita: string[]
  tratti: string[]
  possesso: 'tutte' | 'possedute' | 'mancanti'
}

export const FILTRI_VUOTI: Filtri = {
  query: '',
  colori: [],
  tipi: [],
  costi: [],
  rarita: [],
  tratti: [],
  possesso: 'tutte',
}

/**
 * Sotto questa soglia (caratteri normalizzati) la ricerca nel testo non
 * parte: due lettere stanno dentro mezzo catalogo. Vive qui, e non
 * nell'endpoint, perché anche il client deve saperlo per non chiamare invano.
 */
export const MIN_TESTO = 3

const NESSUNA: ReadonlySet<string> = new Set()

/**
 * Un'unica normalizzazione per seriali e nomi: minuscolo, senza accenti, senza
 * punteggiatura né spazi. Così "FB01-001" e "fb01001" sono la stessa cosa, e
 * lo sono anche "Son Goku", "son goku" e "songoku" — chi cerca di fretta non
 * digita i separatori.
 */
export const normalizza = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9]/g, '')

// "vegetta" -> "vegeta". Le doppie di troppo sono il refuso più comune su
// questi nomi, e collassarle da entrambi i lati le annulla.
const senzaDoppie = (s: string) => s.replace(/(.)\1+/g, '$1')

// Tutte le lettere della query compaiono nel bersaglio, nello stesso ordine:
// tollera le lettere mancanti ("sn goku" trova "Son Goku").
function sottosequenza(q: string, target: string) {
  if (q === '') return true
  let i = 0
  for (const c of target) if (c === q[i] && ++i === q.length) return true
  return false
}

/**
 * Tre livelli, dal più stringente al più tollerante: 0 = il nome inizia con la
 * query, 1 = la contiene, 2 = ci somiglia a meno di refusi. `null` = non
 * combacia. Il punteggio serve a ordinare i suggerimenti, non solo a filtrare.
 *
 * La tolleranza ai refusi parte da 4 caratteri: sotto quella soglia una
 * sottosequenza combacia con mezzo catalogo ("sg" sta dentro quasi ogni nome)
 * e l'aiuto diventerebbe rumore.
 */
export function punteggioNome(qn: string, nome: string): number | null {
  const n = normalizza(nome)
  if (qn === '' || n.startsWith(qn)) return 0
  if (n.includes(qn)) return 1
  if (qn.length >= 4 && sottosequenza(senzaDoppie(qn), senzaDoppie(n))) return 2
  return null
}

function combaciaTesto(qn: string, printing: Printing) {
  if (qn === '') return true
  if (normalizza(printing.card.cardNo).includes(qn)) return true
  return punteggioNome(qn, printing.front?.name ?? '') !== null
}

export function filtra(
  printings: Printing[],
  f: Filtri,
  possedute: ReadonlySet<string> = NESSUNA,
  perTesto: ReadonlySet<string> | null = null,
) {
  const qn = normalizza(f.query)

  return printings.filter((p) => {
    const face = p.front
    // Una carta "ALL" è di ogni colore: escluderla da un filtro di colore
    // sarebbe falso, dice il contrario di quello che c'è stampato sopra.
    const colore = face?.color
    if (f.colori.length && !(colore === 'ALL' || (colore && f.colori.includes(colore)))) return false
    if (f.tipi.length && !f.tipi.includes(p.card.cardType)) return false
    if (f.costi.length && !(face?.cost != null && f.costi.includes(face.cost))) return false
    if (f.rarita.length && !(p.card.rarity && f.rarita.includes(p.card.rarity))) return false
    if (f.tratti.length && !f.tratti.some((nome) => face?.tratti.includes(nome))) return false
    if (f.possesso !== 'tutte') {
      // L'identità di possesso è la stampa: l'alt-art si colleziona per sé.
      const ha = possedute.has(idStampa(p.card.cardNo, p.image.variant))
      if (ha !== (f.possesso === 'possedute')) return false
    }
    if (perTesto && !perTesto.has(p.card.cardNo)) return false
    return combaciaTesto(qn, p)
  })
}

/**
 * Nomi da proporre sotto il campo di ricerca. Chi non sa scrivere il nome non
 * ha bisogno di più risultati sbagliati: ha bisogno di vedere quello giusto e
 * poterlo cliccare. I nomi si ripetono fra le stampe, quindi si deduplicano.
 */
export function suggerimenti(printings: Printing[], query: string, max = 7): string[] {
  const qn = normalizza(query)
  if (qn.length < 2) return []

  const migliori = new Map<string, number>()
  for (const p of printings) {
    const nome = p.front?.name
    if (!nome) continue
    const punteggio = punteggioNome(qn, nome)
    if (punteggio === null) continue
    const precedente = migliori.get(nome)
    if (precedente === undefined || punteggio < precedente) migliori.set(nome, punteggio)
  }

  return [...migliori]
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
    .slice(0, max)
    .map(([nome]) => nome)
}
