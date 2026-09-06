import { afterAll, beforeEach, expect, test } from 'vitest'
import { prisma } from '@/lib/prisma'
import { schedaCarta } from '@/lib/queries/carta'
import { listaLeader } from '@/lib/queries/mazzo'
import { reset } from '../helpers/db'

beforeEach(reset)
afterAll(async () => {
  await reset()
  await prisma.$disconnect()
})

/**
 * Un Leader con le sue due facce. I testi sono inventati e brevi di proposito:
 * `AGENTS.md` vieta di incollare nei test il testo integrale delle skill, che è
 * materiale protetto di Bandai.
 */
async function seedLeader() {
  const set = await prisma.set.create({
    data: { code: 'FB01', name: 'Awakened Pulse', type: 'BOOSTER', officialCategoryId: 583001 },
  })
  const carta = await prisma.card.create({
    data: {
      cardNo: 'FB01-001',
      setId: set.id,
      cardType: 'LEADER',
      faces: {
        create: [
          { side: 'FRONT', name: 'Fronte', color: 'Red', specifiedCost: [], power: 15000, skills: ['[When Attacking]'] },
          { side: 'BACK', name: 'Retro', color: 'Red', specifiedCost: [], power: 25000, skills: ['[Auto]', '[Once per turn]'] },
        ],
      },
    },
  })
  for (const side of ['FRONT', 'BACK'] as const) {
    await prisma.cardImage.create({
      data: {
        cardId: carta.id,
        side,
        variant: '',
        sourceUrl: `https://x/${side}.webp`,
        localPath: `/cards/FB01-001_${side}.webp`,
        listedInSetId: set.id,
      },
    })
  }
  return set
}

/**
 * L'errore facile di questa funzionalità: mostrare il fronte sotto l'etichetta
 * «Awakened». Le due facce devono restare distinte in ogni campo che cambia.
 */
test('il retro di un Leader è la faccia Awakened, non il fronte', async () => {
  await seedLeader()

  const scheda = await schedaCarta('FB01-001')

  expect(scheda?.nome).toBe('Fronte')
  expect(scheda?.retro?.nome).toBe('Retro')
  expect(scheda?.potenza).toBe(15000)
  expect(scheda?.retro?.potenza).toBe(25000)
  expect(scheda?.skills).toHaveLength(1)
  expect(scheda?.retro?.skills).toHaveLength(2)
  expect(scheda?.immagine).toBe('/cards/FB01-001_FRONT.webp')
  expect(scheda?.retro?.immagine).toBe('/cards/FB01-001_BACK.webp')
})

test('una carta senza faccia Awakened non ne inventa una', async () => {
  const set = await seedLeader()
  await prisma.card.create({
    data: {
      cardNo: 'FB01-050',
      setId: set.id,
      cardType: 'BATTLE',
      faces: { create: [{ side: 'FRONT', name: 'Battaglia', color: 'Red', specifiedCost: [], skills: [] }] },
    },
  })

  expect((await schedaCarta('FB01-050'))?.retro).toBeNull()
})

/** Senza l'immagine del retro le due miniature nella colonna sarebbero una. */
test('listaLeader porta anche l illustrazione Awakened', async () => {
  await seedLeader()

  const leader = await listaLeader()

  expect(leader).toHaveLength(1)
  expect(leader[0]!.immagine).toBe('/cards/FB01-001_FRONT.webp')
  expect(leader[0]!.immagineRetro).toBe('/cards/FB01-001_BACK.webp')
})

test('la scheda porta rarità, potenza combo, costo specificato e provenienza', async () => {
  const set = await prisma.set.create({
    data: { code: 'FB01', name: 'Awakened Pulse', type: 'BOOSTER', officialCategoryId: 583001 },
  })
  await prisma.card.create({
    data: {
      cardNo: 'FB01-002',
      setId: set.id,
      cardType: 'BATTLE',
      rarity: 'SR',
      obtainedFrom: 'Awakened Pulse [FB01]',
      faces: {
        create: [
          {
            side: 'FRONT',
            name: 'Prova',
            color: 'Red',
            cost: 3,
            specifiedCost: ['-R2-'],
            power: 20000,
            comboPower: 10000,
            skills: ['[Auto] Riga inventata.'],
          },
        ],
      },
    },
  })

  const scheda = await schedaCarta('FB01-002')

  expect(scheda).toMatchObject({
    rarita: 'SR',
    potenzaCombo: 10000,
    costoSpecificato: ['-R2-'],
    ottenutaDa: 'Awakened Pulse [FB01]',
  })
})

test('una carta che non esiste non ha scheda', async () => {
  expect(await schedaCarta('ZZZZ-999')).toBeNull()
})
