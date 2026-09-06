import { afterAll, beforeEach, expect, test } from 'vitest'
import { prisma } from '@/lib/prisma'
import { listaLeader, poolPerLeader } from '@/lib/queries/mazzo'
import { reset } from '../helpers/db'

beforeEach(reset)
afterAll(async () => {
  await reset()
  await prisma.$disconnect()
})

/**
 * Il pool di prova contiene i casi che il costruttore deve trattare bene:
 * un colore per ogni Leader, una carta il cui colore NON è nel database ma si
 * ricava dal costo specificato, una senza faccia (come FP-022), e le due
 * categorie che non stanno mai nel mazzo — Leader e Segnalini Energia.
 */
async function semina() {
  const set = await prisma.set.create({
    data: { code: 'FB01', name: 'Awakened Pulse', type: 'BOOSTER', officialCategoryId: 583001 },
  })
  const carta = (cardNo: string, cardType: 'BATTLE' | 'EXTRA' | 'LEADER' | 'ENERGY_MARKER', faces: object[]) =>
    prisma.card.create({ data: { cardNo, setId: set.id, cardType, faces: { create: faces as never } } })

  const f = (color: string | null, specifiedCost: string[] = [], skills: string[] = []) => ({
    side: 'FRONT' as const,
    name: 'X',
    color,
    specifiedCost,
    skills,
  })

  await carta('FB01-001', 'LEADER', [f('Red')])
  await carta('FB01-010', 'BATTLE', [f('Red')])
  await carta('FB01-011', 'BATTLE', [f('Blue')])
  await carta('FB01-012', 'EXTRA', [f('Green')])
  // Colore assente in database ma ricavabile: è la prova che il Task 1 arriva
  // fino a qui.
  await carta('FP-009', 'BATTLE', [f(null, ['R'])])
  // Senza faccia, come FP-022: non deve comparire in nessun pool.
  await carta('FP-022', 'BATTLE', [])
  await carta('E-01', 'ENERGY_MARKER', [f('Red')])
  return set
}

test('listaLeader restituisce solo i Leader', async () => {
  await semina()
  const leader = await listaLeader()
  expect(leader.map((l) => l.cardNo)).toEqual(['FB01-001'])
})

test('il pool di un Leader rosso non contiene altri colori', async () => {
  await semina()
  const pool = await poolPerLeader('Red')
  expect(pool.map((c) => c.cardNo).sort()).toEqual(['FB01-010', 'FP-009'])
})

test('il pool contiene le carte col colore ricavato dal costo specificato', async () => {
  await semina()
  const pool = await poolPerLeader('Red')
  expect(pool.find((c) => c.cardNo === 'FP-009')?.colore).toBe('Red')
})

/** FP-030 è l'unico Leader di colore ALL: ammette tutto. */
test('un Leader ALL ammette ogni colore', async () => {
  await semina()
  const pool = await poolPerLeader('ALL')
  expect(pool.map((c) => c.cardNo).sort()).toEqual(['FB01-010', 'FB01-011', 'FB01-012', 'FP-009'])
})

test('nel pool non entrano né Leader né Segnalini Energia né carte senza scheda', async () => {
  await semina()
  const dentro = (await poolPerLeader('ALL')).map((c) => c.cardNo)
  expect(dentro).not.toContain('FB01-001')
  expect(dentro).not.toContain('E-01')
  expect(dentro).not.toContain('FP-022')
})

test('senza Leader il pool è vuoto invece di essere tutto', async () => {
  await semina()
  expect(await poolPerLeader(null)).toEqual([])
})
