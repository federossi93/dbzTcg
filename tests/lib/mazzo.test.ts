import { expect, test } from 'vitest'
import { coloriAmmessi, problemi, puoAggiungere, totaleCarte, type CartaPool, type Mazzo } from '@/lib/mazzo'

const carta = (cardNo: string, extra: Partial<CartaPool> = {}): CartaPool => ({
  cardNo,
  nome: 'X',
  colore: 'Red',
  copieIllimitate: false,
  dragonBall: false,
  ...extra,
})

const mazzo = (carte: Record<string, number>, leader = 'L-RED'): Mazzo => ({
  id: '1',
  nome: 'test',
  leader,
  carte,
  creato: '',
  aggiornato: '',
})

test('un Leader ammette il proprio colore, quello ALL li ammette tutti', () => {
  expect(coloriAmmessi('Red')).toEqual(['Red'])
  expect(coloriAmmessi('ALL')).toEqual(['Black', 'Blue', 'Green', 'Red', 'Yellow'])
  expect(coloriAmmessi(null)).toEqual([])
})

test('la quinta copia della stessa carta è bloccata', () => {
  expect(puoAggiungere(mazzo({ 'FB01-020': 3 }), carta('FB01-020'), 'Red', new Map())).toBe(true)
  expect(puoAggiungere(mazzo({ 'FB01-020': 4 }), carta('FB01-020'), 'Red', new Map())).toEqual({
    regola: 'copie',
    max: 4,
    cardNo: 'FB01-020',
  })
})

/**
 * Due carte ricadono sotto la regola 6-1-4-3: le loro `[Permanent]`
 * sostituiscono il limite di 4. Bloccarle sarebbe sbagliato proprio su di esse.
 */
test('la carta a copie illimitate non ha limite', () => {
  const c = carta('FB05-001', { copieIllimitate: true })
  expect(puoAggiungere(mazzo({ 'FB05-001': 9 }), c, 'Red', new Map())).toBe(true)
})

test('le carte [Dragon Ball] sono illimitate per numero ma al massimo 7 in totale', () => {
  const db = (n: string) => carta(n, { dragonBall: true })
  // Il pool va passato, o `totaleDragonBall` conta zero e il test passerebbe
  // per il motivo sbagliato invece che perché la regola funziona.
  const pool = new Map([db('DB-1'), db('DB-2'), db('DB-3')].map((c) => [c.cardNo, c]))
  expect(puoAggiungere(mazzo({ 'DB-1': 6 }), db('DB-1'), 'Red', pool)).toBe(true)
  expect(puoAggiungere(mazzo({ 'DB-1': 4, 'DB-2': 3 }), db('DB-3'), 'Red', pool)).toEqual({
    regola: 'dragonBall',
    max: 7,
  })
})

test('un colore fuori dal Leader è rifiutato', () => {
  expect(puoAggiungere(mazzo({}), carta('X', { colore: 'Blue' }), 'Red', new Map())).toEqual({
    regola: 'colore',
    colore: 'Blue',
  })
  // Le due promo senza scheda non hanno colore: nessun Leader può includerle.
  expect(puoAggiungere(mazzo({}), carta('FP-022', { colore: null }), 'Red', new Map())).toEqual({
    regola: 'colore',
    colore: null,
  })
})

test('un Leader ALL accetta ogni colore', () => {
  for (const colore of ['Black', 'Blue', 'Green', 'Red', 'Yellow']) {
    expect(puoAggiungere(mazzo({}), carta('X', { colore }), 'ALL', new Map())).toBe(true)
  }
})

test('la sessantunesima carta è bloccata', () => {
  expect(puoAggiungere(mazzo({ pieno: 60 }), carta('altra'), 'Red', new Map())).toEqual({
    regola: 'mazzoPieno',
    max: 60,
  })
})

/** Sotto le 50 si sta ancora costruendo: è un avanzamento, non un errore. */
test('problemi elenca cosa manca perché il mazzo sia legale', () => {
  expect(problemi(mazzo({ a: 49 }))).toEqual([{ regola: 'minime', min: 50, n: 49 }])
  expect(problemi(mazzo({ a: 4, b: 46 }))).toEqual([])
  expect(problemi({ ...mazzo({ a: 50 }), leader: '' })).toContainEqual({ regola: 'serveLeader' })
  expect(problemi(mazzo({ a: 61 }))).toContainEqual({ regola: 'massime', max: 60, n: 61 })
})

test('totaleCarte somma le copie, non le voci', () => {
  expect(totaleCarte(mazzo({ a: 4, b: 2 }))).toBe(6)
})

/**
 * La ragione di tutto il rifacimento: la logica di gioco non deve più
 * possedere la copia. Se una regola tornasse a restituire una frase questo
 * test la coglie, senza dipendere da quale frase sia.
 */
test('nessuna regola restituisce testo', () => {
  const esiti: unknown[] = [
    puoAggiungere(mazzo({ 'FB01-020': 4 }), carta('FB01-020'), 'Red', new Map()),
    puoAggiungere(mazzo({}), carta('X', { colore: 'Blue' }), 'Red', new Map()),
    puoAggiungere(mazzo({ pieno: 60 }), carta('altra'), 'Red', new Map()),
    ...problemi(mazzo({ a: 1 }, '')),
  ]
  for (const e of esiti) expect(typeof e).not.toBe('string')
})
