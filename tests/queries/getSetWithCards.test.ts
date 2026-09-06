import { afterAll, beforeEach, expect, test } from 'vitest'
import { prisma } from '@/lib/prisma'
import { getSetWithCards, listSets } from '@/lib/queries/cards'
import { reset } from '../helpers/db'

beforeEach(reset)
afterAll(async () => {
  await reset()
  await prisma.$disconnect()
})

/**
 * FB01-004 e il caso reale del difetto: e una carta FB01 (`Card.setId`), ma
 * i suoi alt-art _p1/_p2/_p3 sono stati dichiarati dalla lista Promo, non da
 * quella di FB01. `getSetWithCards` deve mostrare in ciascun set solo le
 * stampe che QUEL set ha dichiarato (`CardImage.listedInSetId`), non tutte
 * le stampe della carta.
 */
async function seedFB01004ConAltArtPromo() {
  const fb01 = await prisma.set.create({
    data: { code: 'FB01', name: 'Awakened Pulse', type: 'BOOSTER', officialCategoryId: 583001 },
  })
  const promo = await prisma.set.create({
    data: { code: 'PROMO', name: 'Promotion Card', type: 'PROMO', officialCategoryId: 583901 },
  })
  const card = await prisma.card.create({
    data: {
      cardNo: 'FB01-004',
      setId: fb01.id,
      cardType: 'BATTLE',
      faces: { create: [{ side: 'FRONT', name: 'Whis', specifiedCost: [], skills: [] }] },
    },
  })
  await prisma.cardImage.create({
    data: { cardId: card.id, side: 'FRONT', variant: '', sourceUrl: 'https://x/FB01-004.webp', listedInSetId: fb01.id },
  })
  for (const variant of ['_p1', '_p2', '_p3']) {
    await prisma.cardImage.create({
      data: {
        cardId: card.id,
        side: 'FRONT',
        variant,
        sourceUrl: `https://x/FB01-004${variant}.webp`,
        listedInSetId: promo.id,
      },
    })
  }
  return { fb01, promo, card }
}

test('la griglia di FB01 esclude gli alt-art di FB01-004 dichiarati da Promo', async () => {
  await seedFB01004ConAltArtPromo()

  const set = await getSetWithCards('FB01')

  expect(set).not.toBeNull()
  const varianti = set!.printings.map((p) => p.image.variant)
  expect(varianti).toEqual([''])
})

test('la griglia di Promo mostra esattamente gli alt-art di FB01-004 che ha dichiarato', async () => {
  await seedFB01004ConAltArtPromo()

  const set = await getSetWithCards('PROMO')

  expect(set).not.toBeNull()
  const varianti = set!.printings.map((p) => p.image.variant).sort()
  expect(varianti).toEqual(['_p1', '_p2', '_p3'])
})

test('la stampa base di FB01-004 resta sotto FB01 anche se i suoi alt-art sono altrove', async () => {
  await seedFB01004ConAltArtPromo()

  const set = await getSetWithCards('FB01')

  expect(set!.printings.map((p) => p.card.cardNo)).toEqual(['FB01-004'])
})

/**
 * Le tre stampe alt-art sono della STESSA carta: la scheda va calcolata una
 * volta e condivisa per riferimento, cosi il serializzatore di React la scrive
 * una volta sola invece di tre. Su PROMO sono 731 stampe di 469 carte.
 *
 * Il confronto e per identita (`toBe`), non per valore: due oggetti uguali ma
 * distinti passerebbero un `toEqual` e verrebbero comunque serializzati due
 * volte, che e esattamente il difetto.
 */
test('le stampe della stessa carta condividono la scheda, non la ricopiano', async () => {
  await seedFB01004ConAltArtPromo()

  const set = await getSetWithCards('PROMO')
  const [prima, ...altre] = set!.printings

  expect(altre).toHaveLength(2)
  for (const p of altre) {
    expect(p.card).toBe(prima!.card)
    expect(p.front).toBe(prima!.front)
  }
  // Il retro invece appartiene alla stampa: non va condiviso.
  expect(new Set(set!.printings.map((p) => p.image.variant)).size).toBe(3)
})

/** `faces` grezze non le legge nessun componente, e facevano viaggiare ogni
 *  abilita due volte per stampa. Se tornassero, il payload raddoppierebbe in
 *  silenzio. */
test('le facce grezze non finiscono nel payload', async () => {
  await seedFB01004ConAltArtPromo()

  const set = await getSetWithCards('PROMO')
  expect(set!.printings[0]!.card).not.toHaveProperty('faces')
  expect(set!.printings[0]!.front).not.toBeNull()
})

test('un codice set sconosciuto restituisce null', async () => {
  expect(await getSetWithCards('ZZZZ')).toBeNull()
})

/**
 * Il difetto segnalato: ordinare per numero di carta impone un ordine che la
 * lista ufficiale non ha mai avuto. Qui `posizione` e deliberatamente
 * all'INVERSO dell'ordine naturale dei `cardNo`, cosi il test fallisce se
 * `getSetWithCards` torna a ordinare per numero di carta invece che per
 * `posizione`.
 */
test('le stampe sono ordinate per posizione, non per numero di carta', async () => {
  const set = await prisma.set.create({
    data: { code: 'FB02', name: 'Blazing Aura', type: 'BOOSTER', officialCategoryId: 583002 },
  })
  const cardA = await prisma.card.create({ data: { cardNo: 'FB02-002', setId: set.id, cardType: 'BATTLE' } })
  const cardB = await prisma.card.create({ data: { cardNo: 'FB02-001', setId: set.id, cardType: 'BATTLE' } })
  await prisma.cardImage.create({
    data: { cardId: cardA.id, side: 'FRONT', variant: '', sourceUrl: 'https://x/a.webp', listedInSetId: set.id, posizione: 1 },
  })
  await prisma.cardImage.create({
    data: { cardId: cardB.id, side: 'FRONT', variant: '', sourceUrl: 'https://x/b.webp', listedInSetId: set.id, posizione: 2 },
  })

  const result = await getSetWithCards('FB02')

  expect(result!.printings.map((p) => p.card.cardNo)).toEqual(['FB02-002', 'FB02-001'])
})

/**
 * EVENT (Release Event Pack) resta nel database - `verify` deve continuare a
 * segnalarlo come SKIP - ma non ha mai dichiarato una singola stampa FRONT:
 * non e' contenuto inaccessibile, e' vuoto alla fonte. Offrirlo nel
 * selettore porterebbe solo a un vicolo cieco. La regola e' generale (almeno
 * una stampa FRONT dichiarata), non un caso speciale sul codice EVENT: se un
 * altro set annunciato ma non ancora pubblicato comparisse nel database,
 * resterebbe nascosto allo stesso modo finche' non avesse contenuto.
 */
async function seedSetConEUnoSenzaStampeFront() {
  for (let i = 1; i <= 27; i++) {
    const code = `S${i}`
    const set = await prisma.set.create({
      data: { code, name: `Set ${i}`, type: 'BOOSTER', officialCategoryId: 900000 + i },
    })
    const card = await prisma.card.create({ data: { cardNo: `${code}-001`, setId: set.id, cardType: 'BATTLE' } })
    await prisma.cardImage.create({
      data: { cardId: card.id, side: 'FRONT', variant: '', sourceUrl: `https://x/${code}-001.webp`, listedInSetId: set.id },
    })
  }
  await prisma.set.create({
    data: { code: 'EVENT', name: 'Release Event Pack', type: 'EVENT_PACK', officialCategoryId: 999999 },
  })
}

test('listSets esclude EVENT perche non ha mai dichiarato una stampa FRONT', async () => {
  await seedSetConEUnoSenzaStampeFront()

  const sets = await listSets()

  expect(sets.map((s) => s.code)).not.toContain('EVENT')
  expect(sets).toHaveLength(27)
})
