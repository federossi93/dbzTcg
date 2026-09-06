import { MAX_COPIE, type Mazzo } from '@/lib/mazzo'
import { ordinaPool } from '@/lib/pool'
import type { CartaDelPool } from '@/lib/queries/mazzo'

type Pool = Map<string, CartaDelPool>

export type ColonnaCurva = { costo: number; battle: number; extra: number }

/**
 * Quante carte per ogni costo, con Battle ed Extra distinte. È il colpo
 * d'occhio che dice se un mazzo parte lento o veloce.
 *
 * Si contano le COPIE e non le voci: quattro copie di una carta da 1 pesano
 * sulla curva quanto quattro carte diverse da 1, che è il punto.
 *
 * Le colonne vuote in mezzo restano: un buco a costo 3 è un'informazione, e
 * saltarlo farebbe leggere la curva come se quel costo non esistesse.
 */
export function curvaCosti(mazzo: Mazzo, pool: Pool): ColonnaCurva[] {
  const per = new Map<number, ColonnaCurva>()

  for (const [cardNo, quante] of Object.entries(mazzo.carte)) {
    const carta = pool.get(cardNo)
    if (!carta || carta.costo === null) continue
    const colonna = per.get(carta.costo) ?? { costo: carta.costo, battle: 0, extra: 0 }
    if (carta.tipo === 'EXTRA') colonna.extra += quante
    else colonna.battle += quante
    per.set(carta.costo, colonna)
  }

  if (per.size === 0) return []
  const costi = [...per.keys()]
  const da = 0
  const a = Math.max(...costi)
  return Array.from({ length: a - da + 1 }, (_, i) => per.get(da + i) ?? { costo: da + i, battle: 0, extra: 0 })
}

export type Riassunto = {
  battle: number
  extra: number
  costoMedio: number | null
  /** Copie per livello di potenza combo, in ordine crescente. Solo i livelli presenti nel mazzo. */
  combo: { potenza: number; copie: number }[]
}

export function riassunto(mazzo: Mazzo, pool: Pool): Riassunto {
  let battle = 0
  let extra = 0
  let somma = 0
  let conCosto = 0
  const perCombo = new Map<number, number>()

  for (const [cardNo, quante] of Object.entries(mazzo.carte)) {
    const carta = pool.get(cardNo)
    if (!carta) continue
    if (carta.tipo === 'EXTRA') extra += quante
    else battle += quante
    // Le carte senza costo pubblicato restano fuori dalla media invece di
    // valere zero, che l'abbasserebbe raccontando una cosa falsa.
    if (carta.costo !== null) {
      somma += carta.costo * quante
      conCosto += quante
    }
    // Stesso principio per i combo: una carta senza potenza combo non si
    // scarta in difesa, quindi non è un combo da zero — non è un combo.
    if (carta.potenzaCombo !== null) {
      perCombo.set(carta.potenzaCombo, (perCombo.get(carta.potenzaCombo) ?? 0) + quante)
    }
  }

  return {
    battle,
    extra,
    costoMedio: conCosto === 0 ? null : Math.round((somma / conCosto) * 10) / 10,
    combo: [...perCombo].sort((a, b) => a[0] - b[0]).map(([potenza, copie]) => ({ potenza, copie })),
  }
}

export type Voce = { cardNo: string; quante: number; carta: CartaDelPool | null; mancanti: number }

/**
 * Le righe del mazzo nello stesso ordine del pool — costo crescente, Extra in
 * fondo — così la lista e la griglia si leggono allo stesso modo.
 *
 * `mancanti` è quante copie restano prima del tetto di quattro, e vale zero
 * dove quel tetto non esiste: le carte a copie illimitate e le [Dragon Ball]
 * hanno regole loro, e segnalarle come incomplete sarebbe una bugia proprio
 * sulle carte che una regola esenta.
 */
export function vociOrdinate(mazzo: Mazzo, pool: Pool): Voce[] {
  const conosciute: CartaDelPool[] = []
  const ignote: string[] = []

  for (const cardNo of Object.keys(mazzo.carte)) {
    const carta = pool.get(cardNo)
    if (carta) conosciute.push(carta)
    else ignote.push(cardNo)
  }

  const voce = (carta: CartaDelPool): Voce => {
    const quante = mazzo.carte[carta.cardNo] ?? 0
    const senzaTetto = carta.copieIllimitate || carta.dragonBall
    return { cardNo: carta.cardNo, quante, carta, mancanti: senzaTetto ? 0 : Math.max(0, MAX_COPIE - quante) }
  }

  return [
    ...ordinaPool(conosciute).map(voce),
    // Il pool non è ancora arrivato, o la carta non è più giocabile: la riga
    // si mostra lo stesso, in coda, invece di sparire senza spiegazione.
    ...ignote.sort().map((cardNo) => ({ cardNo, quante: mazzo.carte[cardNo] ?? 0, carta: null, mancanti: 0 })),
  ]
}
