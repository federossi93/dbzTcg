/**
 * Le regole di costruzione di un mazzo, dal *Comprehensive Rules* §6-1.
 *
 * Funzioni pure: si testano senza React e senza database, ed è la ragione per
 * cui stanno qui e non dentro un componente.
 *
 *   6-1-2   esattamente 1 Leader
 *   6-1-3   50-60 carte, Battle + Extra (il Leader NON è compreso)
 *   6-1-4-1 nessuna carta di un colore che il Leader non ha
 *   6-1-4-2 al massimo 4 copie per NUMERO di carta (non per stampa)
 *   6-1-4-3 le `[Permanent]` che toccano queste regole le sostituiscono
 */
export const COLORI = ['Black', 'Blue', 'Green', 'Red', 'Yellow'] as const

export const MIN_CARTE = 50
export const MAX_CARTE = 60
export const MAX_COPIE = 4
export const MAX_DRAGON_BALL = 7

export type Mazzo = {
  id: string
  nome: string
  leader: string
  /** cardNo → copie. Per NUMERO di carta: le art alternative contano insieme. */
  carte: Record<string, number>
  creato: string
  aggiornato: string
}

/** Ciò che serve del pool per decidere: non l'intera carta. */
export type CartaPool = {
  cardNo: string
  nome: string
  colore: string | null
  /** `[Permanent] You can include as many copies of this card…` (6-1-4-3) */
  copieIllimitate: boolean
  /** `[Dragon Ball]`: copie illimitate per numero, max 7 in totale (6-1-4-3) */
  dragonBall: boolean
}

/** 6-1-4-1. Il Leader `ALL` (FP-030) non esclude nulla. */
export function coloriAmmessi(coloreLeader: string | null): string[] {
  if (coloreLeader === 'ALL') return [...COLORI]
  return coloreLeader ? [coloreLeader] : []
}

export const totaleCarte = (m: Mazzo) => Object.values(m.carte).reduce((a, b) => a + b, 0)

const totaleDragonBall = (m: Mazzo, pool: Map<string, CartaPool>) =>
  Object.entries(m.carte).reduce((a, [n, q]) => a + (pool.get(n)?.dragonBall ? q : 0), 0)

/**
 * `true`, oppure il MOTIVO del rifiuto. Non un booleano: lo stesso valore
 * spegne il pulsante e spiega perché, e due funzioni separate finirebbero per
 * divergere.
 *
 * `pool` serve solo a contare le [Dragon Ball] già nel mazzo; per tutto il
 * resto basta la carta.
 */
/**
 * Perché un motivo e non una frase: finché le regole del gioco possiedono la
 * copia, non sono traducibili senza duplicare le regole. Chi rende il motivo è
 * l'interfaccia, in un posto solo (`testi.regole.motivo`).
 */
export type Motivo =
  | { regola: 'mazzoPieno'; max: number }
  | { regola: 'colore'; colore: string | null }
  | { regola: 'dragonBall'; max: number }
  | { regola: 'copie'; max: number; cardNo: string }

export function puoAggiungere(
  m: Mazzo,
  c: CartaPool,
  coloreLeader: string | null,
  pool: Map<string, CartaPool>,
): true | Motivo {
  if (totaleCarte(m) >= MAX_CARTE) return { regola: 'mazzoPieno', max: MAX_CARTE }

  const ammessi = coloriAmmessi(coloreLeader)
  if (!c.colore || !ammessi.includes(c.colore)) return { regola: 'colore', colore: c.colore }

  if (c.dragonBall) {
    if (totaleDragonBall(m, pool) >= MAX_DRAGON_BALL) return { regola: 'dragonBall', max: MAX_DRAGON_BALL }
    return true
  }
  if (c.copieIllimitate) return true

  const quante = m.carte[c.cardNo] ?? 0
  if (quante >= MAX_COPIE) return { regola: 'copie', max: MAX_COPIE, cardNo: c.cardNo }

  return true
}

export type Problema =
  | { regola: 'serveLeader' }
  | { regola: 'minime'; min: number; n: number }
  | { regola: 'massime'; max: number; n: number }

/** Cosa manca perché il mazzo sia legale. Vuoto = pronto. */
export function problemi(m: Mazzo): Problema[] {
  const out: Problema[] = []
  if (!m.leader) out.push({ regola: 'serveLeader' })
  const n = totaleCarte(m)
  if (n < MIN_CARTE) out.push({ regola: 'minime', min: MIN_CARTE, n })
  if (n > MAX_CARTE) out.push({ regola: 'massime', max: MAX_CARTE, n })
  return out
}
