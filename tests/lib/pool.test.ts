import { expect, test } from 'vitest'
import { filtraPool, ordinaPool } from '@/lib/pool'
import type { CartaDelPool } from '@/lib/queries/mazzo'

const carta = (cardNo: string, tipo: string, costo: number | null, nome = 'X'): CartaDelPool => ({
  cardNo,
  digitalCode: null,
  nome,
  tipo,
  colore: 'Red',
  copieIllimitate: false,
  dragonBall: false,
  costo,
  potenza: null,
  potenzaCombo: null,
  immagine: null,
})

/**
 * L'ordine del gioco digitale ufficiale: le carte si ordinano per costo, e le
 * Extra hanno un posto loro. Costruire un mazzo significa guardare la curva
 * dei costi, non scorrere le espansioni in ordine di uscita.
 */
test('le carte sono ordinate per costo crescente', () => {
  const ordinate = ordinaPool([
    carta('FB01-050', 'BATTLE', 5),
    carta('FB01-010', 'BATTLE', 1),
    carta('FB01-030', 'BATTLE', 3),
  ])

  expect(ordinate.map((c) => c.costo)).toEqual([1, 3, 5])
})

test('le Extra stanno dopo tutte le Battle, anche se costano meno', () => {
  const ordinate = ordinaPool([
    carta('FB01-200', 'EXTRA', 1),
    carta('FB01-050', 'BATTLE', 7),
    carta('FB01-201', 'EXTRA', 2),
    carta('FB01-010', 'BATTLE', 1),
  ])

  expect(ordinate.map((c) => `${c.tipo} ${c.costo}`)).toEqual(['BATTLE 1', 'BATTLE 7', 'EXTRA 1', 'EXTRA 2'])
})

/** A parità di costo l'ordine per numero tiene vicine le carte di un set. */
test('a parità di costo si ordina per numero di carta', () => {
  const ordinate = ordinaPool([carta('FB02-005', 'BATTLE', 2), carta('FB01-099', 'BATTLE', 2)])

  expect(ordinate.map((c) => c.cardNo)).toEqual(['FB01-099', 'FB02-005'])
})

/** Le carte davvero prive di costo restano in coda al proprio gruppo. */
test('le carte senza costo vanno in fondo al loro gruppo, non in testa', () => {
  const ordinate = ordinaPool([
    carta('FB01-900', 'BATTLE', null),
    carta('FB01-010', 'BATTLE', 9),
    carta('FB01-901', 'EXTRA', null),
    carta('FB01-200', 'EXTRA', 3),
  ])

  expect(ordinate.map((c) => c.cardNo)).toEqual(['FB01-010', 'FB01-900', 'FB01-200', 'FB01-901'])
})

test('senza filtri il pool resta intero', () => {
  const pool = [carta('FB01-010', 'BATTLE', 1), carta('FB01-200', 'EXTRA', 3)]

  expect(filtraPool(pool, { query: '', costi: [], tipi: [] })).toHaveLength(2)
})

test('il filtro sul costo tiene solo i costi scelti', () => {
  const pool = [carta('A', 'BATTLE', 1), carta('B', 'BATTLE', 2), carta('C', 'BATTLE', 3)]

  expect(filtraPool(pool, { query: '', costi: [1, 3], tipi: [] }).map((c) => c.cardNo)).toEqual(['A', 'C'])
})

test('il filtro sul tipo separa Battle ed Extra', () => {
  const pool = [carta('A', 'BATTLE', 1), carta('B', 'EXTRA', 1)]

  expect(filtraPool(pool, { query: '', costi: [], tipi: ['EXTRA'] }).map((c) => c.cardNo)).toEqual(['B'])
})

test('la ricerca vale sul nome e sul seriale, senza distinzione di maiuscole', () => {
  const pool = [carta('FB01-010', 'BATTLE', 1, 'Son Goku'), carta('FB01-011', 'BATTLE', 1, 'Vegeta')]

  expect(filtraPool(pool, { query: 'goku', costi: [], tipi: [] }).map((c) => c.cardNo)).toEqual(['FB01-010'])
  expect(filtraPool(pool, { query: 'fb01-011', costi: [], tipi: [] }).map((c) => c.cardNo)).toEqual(['FB01-011'])
})

/**
 * I filtri devono comporsi come un'intersezione: se l'ordine in cui li applico
 * cambiasse il risultato, la griglia mostrerebbe cose diverse a seconda di
 * quale pastiglia si preme per prima.
 */
test('i filtri si compongono, e l ordine in cui si applicano non conta', () => {
  const pool = [
    carta('A', 'BATTLE', 1, 'Goku'),
    carta('B', 'EXTRA', 1, 'Goku'),
    carta('C', 'BATTLE', 2, 'Goku'),
    carta('D', 'BATTLE', 1, 'Vegeta'),
  ]

  const insieme = filtraPool(pool, { query: 'goku', costi: [1], tipi: ['BATTLE'] })
  expect(insieme.map((c) => c.cardNo)).toEqual(['A'])

  const passoPasso = filtraPool(
    filtraPool(filtraPool(pool, { query: 'goku', costi: [], tipi: [] }), { query: '', costi: [1], tipi: [] }),
    { query: '', costi: [], tipi: ['BATTLE'] },
  )
  expect(passoPasso.map((c) => c.cardNo)).toEqual(insieme.map((c) => c.cardNo))
})
