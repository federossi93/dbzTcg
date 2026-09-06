import { afterAll, beforeEach, expect, test } from 'vitest'
import { prisma } from '@/lib/prisma'
import { reset } from '../helpers/db'

beforeEach(reset)
afterAll(async () => {
  await reset()
  await prisma.$disconnect()
})

test('un Leader ha due facce con valori distinti', async () => {
  const set = await prisma.set.create({
    data: { code: 'FB11', name: 'Brightness of Hope', type: 'BOOSTER', officialCategoryId: 583011 },
  })

  await prisma.card.create({
    data: {
      cardNo: 'FB11-001',
      setId: set.id,
      rarity: 'L',
      cardType: 'LEADER',
      faces: {
        create: [
          { side: 'FRONT', name: 'Son Goku', color: 'Red', power: 15000, specifiedCost: [], skills: [] },
          { side: 'BACK', name: 'Son Goku', color: 'Red', power: 20000, specifiedCost: [], skills: [] },
        ],
      },
    },
  })

  const faces = await prisma.cardFace.findMany()
  expect(faces).toHaveLength(2)
  expect(faces.find((f) => f.side === 'FRONT')!.power).toBe(15000)
  expect(faces.find((f) => f.side === 'BACK')!.power).toBe(20000)
})

test('cardNo è unico a livello globale', async () => {
  const set = await prisma.set.create({
    data: { code: 'FB01', name: 'Awakened Pulse', type: 'BOOSTER', officialCategoryId: 583001 },
  })
  await prisma.card.create({ data: { cardNo: 'FB01-004', setId: set.id, cardType: 'BATTLE' } })

  await expect(
    prisma.card.create({ data: { cardNo: 'FB01-004', setId: set.id, cardType: 'BATTLE' } }),
  ).rejects.toThrow()
})

test('la rarità può essere assente sulle Energy Marker', async () => {
  const set = await prisma.set.create({
    data: { code: 'PROMO', name: 'Promotion Card', type: 'PROMO', officialCategoryId: 583901 },
  })
  const card = await prisma.card.create({
    data: { cardNo: 'E-01', setId: set.id, cardType: 'ENERGY_MARKER', rarity: null },
  })

  expect(card.rarity).toBeNull()
})
