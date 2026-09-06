import { expect, test } from 'vitest'
import { curvaCosti, riassunto, vociOrdinate } from '@/lib/statistiche'
import type { Mazzo } from '@/lib/mazzo'
import type { CartaDelPool } from '@/lib/queries/mazzo'

const carta = (cardNo: string, tipo: string, costo: number | null, extra: Partial<CartaDelPool> = {}): CartaDelPool => ({
  cardNo,
  digitalCode: null,
  nome: cardNo,
  tipo,
  colore: 'Red',
  copieIllimitate: false,
  dragonBall: false,
  costo,
  potenza: null,
  potenzaCombo: null,
  immagine: null,
  ...extra,
})

const pool = (...carte: CartaDelPool[]) => new Map(carte.map((c) => [c.cardNo, c]))

const mazzo = (carte: Record<string, number>): Mazzo => ({
  id: '1',
  nome: 'test',
  leader: 'L',
  carte,
  creato: '',
  aggiornato: '',
})

test('la curva conta le copie, non le voci, e separa Battle da Extra', () => {
  const p = pool(carta('A', 'BATTLE', 1), carta('B', 'BATTLE', 1), carta('C', 'EXTRA', 1), carta('D', 'BATTLE', 3))

  const curva = curvaCosti(mazzo({ A: 4, B: 2, C: 3, D: 1 }), p)

  expect(curva.find((v) => v.costo === 1)).toEqual({ costo: 1, battle: 6, extra: 3 })
  expect(curva.find((v) => v.costo === 3)).toEqual({ costo: 3, battle: 1, extra: 0 })
})

/** La curva parte da zero e tiene visibili anche i costi senza carte. */
test('la curva parte da zero e tiene le colonne vuote', () => {
  const p = pool(carta('A', 'BATTLE', 1), carta('B', 'BATTLE', 4))

  expect(curvaCosti(mazzo({ A: 1, B: 1 }), p).map((v) => v.costo)).toEqual([0, 1, 2, 3, 4])
})

test('la curva conta le carte a costo zero', () => {
  const p = pool(carta('A', 'EXTRA', 0), carta('B', 'BATTLE', 2))

  expect(curvaCosti(mazzo({ A: 2, B: 1 }), p)[0]).toEqual({ costo: 0, battle: 0, extra: 2 })
})

test('un mazzo vuoto non ha curva', () => {
  expect(curvaCosti(mazzo({}), pool())).toEqual([])
})

test('il riassunto conta le copie e la media pesa sulle copie', () => {
  const p = pool(carta('A', 'BATTLE', 1), carta('B', 'EXTRA', 5))

  // 3 copie da 1 e 1 da 5 fanno 8 su 4 carte: 2, non 3 come darebbe la media
  // dei due costi distinti.
  expect(riassunto(mazzo({ A: 3, B: 1 }), p)).toEqual({ battle: 3, extra: 1, costoMedio: 2, combo: [] })
})

/** Le carte senza costo non devono trascinare la media né valere zero. */
test('le carte senza costo restano fuori dalla media', () => {
  const p = pool(carta('A', 'BATTLE', 4), carta('B', 'BATTLE', null))

  expect(riassunto(mazzo({ A: 1, B: 1 }), p).costoMedio).toBe(4)
})

test('il riassunto conta i combo per livello, sulle copie e non sulle voci', () => {
  const p = pool(
    carta('A', 'BATTLE', 1, { potenzaCombo: 5000 }),
    carta('B', 'BATTLE', 2, { potenzaCombo: 10000 }),
    carta('C', 'EXTRA', 1, { potenzaCombo: 10000 }),
  )

  expect(riassunto(mazzo({ A: 4, B: 2, C: 1 }), p).combo).toEqual([
    { potenza: 5000, copie: 4 },
    { potenza: 10000, copie: 3 },
  ])
})

/** 215 Battle del catalogo non hanno potenza combo: non si possono scartare
 * in difesa, quindi restano FUORI dal conteggio invece di valere zero. */
test('le carte senza potenza combo non entrano nel conteggio', () => {
  const p = pool(carta('A', 'BATTLE', 1))

  expect(riassunto(mazzo({ A: 4 }), p).combo).toEqual([])
})

test('un mazzo vuoto non ha costo medio', () => {
  expect(riassunto(mazzo({}), pool()).costoMedio).toBeNull()
})

/**
 * Le righe seguono lo stesso ordine del pool — costo crescente, Extra in
 * fondo — così la lista e la griglia si leggono allo stesso modo.
 */
test('le voci sono ordinate per costo con le Extra in fondo', () => {
  const p = pool(carta('A', 'EXTRA', 1), carta('B', 'BATTLE', 5), carta('C', 'BATTLE', 2))

  expect(vociOrdinate(mazzo({ A: 1, B: 1, C: 1 }), p).map((v) => v.cardNo)).toEqual(['C', 'B', 'A'])
})

/** Il pool non è ancora arrivato: le righe si mostrano lo stesso, in coda. */
test('una carta che il pool non conosce ancora finisce in fondo, non sparisce', () => {
  const p = pool(carta('A', 'BATTLE', 2))

  const voci = vociOrdinate(mazzo({ A: 1, SCONOSCIUTA: 2 }), p)

  expect(voci.map((v) => v.cardNo)).toEqual(['A', 'SCONOSCIUTA'])
  expect(voci[1]!.carta).toBeNull()
  expect(voci[1]!.quante).toBe(2)
})

/**
 * Le due eccezioni del gioco non hanno il tetto di 4 copie: segnalarle come
 * «incomplete» sarebbe una bugia proprio sulle carte che una regola esenta.
 */
test('le copie mancanti non si contano dove il limite di 4 non vale', () => {
  const p = pool(
    carta('NORMALE', 'BATTLE', 1),
    carta('ILLIMITATA', 'BATTLE', 1, { copieIllimitate: true }),
    carta('DB', 'BATTLE', 1, { dragonBall: true }),
  )

  const voci = vociOrdinate(mazzo({ NORMALE: 2, ILLIMITATA: 2, DB: 2 }), p)
  const mancanti = Object.fromEntries(voci.map((v) => [v.cardNo, v.mancanti]))

  expect(mancanti).toEqual({ NORMALE: 2, ILLIMITATA: 0, DB: 0 })
})
