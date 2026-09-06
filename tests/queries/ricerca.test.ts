import { afterAll, beforeEach, expect, test } from 'vitest'
import { prisma } from '@/lib/prisma'
import { cercaTesto, invalidaIndice } from '@/lib/queries/ricerca'
import { reset } from '../helpers/db'

beforeEach(async () => {
  await reset()
  // L'indice è una cache di modulo: fra un test e l'altro il database cambia.
  invalidaIndice()
})
afterAll(async () => {
  await reset()
  await prisma.$disconnect()
})

/** Righe inventate brevi: niente testi reali di Bandai nei test. */
async function seed() {
  const set = await prisma.set.create({
    data: { code: 'FB01', name: 'Awakened Pulse', type: 'BOOSTER', officialCategoryId: 583001 },
  })
  await prisma.card.create({
    data: {
      cardNo: 'FB01-010',
      setId: set.id,
      cardType: 'BATTLE',
      faces: { create: [{ side: 'FRONT', name: 'A', specifiedCost: [], skills: ['[Auto] Xyzzy the barrier.'] }] },
    },
  })
  await prisma.card.create({
    data: {
      cardNo: 'FB01-001',
      setId: set.id,
      cardType: 'LEADER',
      faces: {
        create: [
          { side: 'FRONT', name: 'B', specifiedCost: [], skills: ['[Activate:Main] Grault once.'] },
          { side: 'BACK', name: 'B', specifiedCost: [], skills: ['[Permanent] Plugh forever.'] },
        ],
      },
    },
  })
}

test('trova nel testo ignorando maiuscole e separatori', async () => {
  await seed()

  expect(await cercaTesto('xyzzy')).toEqual(['FB01-010'])
  expect(await cercaTesto('XY-zzy')).toEqual(['FB01-010'])
})

test('cerca anche sul retro Awakened dei Leader', async () => {
  await seed()

  expect(await cercaTesto('plugh')).toEqual(['FB01-001'])
})

test('sotto i tre caratteri normalizzati risponde vuoto', async () => {
  await seed()

  expect(await cercaTesto('xy')).toEqual([])
})
