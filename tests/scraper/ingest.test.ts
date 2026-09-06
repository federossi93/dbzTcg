import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeEach, expect, test } from 'vitest'
import { prisma } from '@/lib/prisma'
import { cachePath } from '../../scripts/scraper/http'
import { ingestCards, listUrl, resolveSetCode } from '../../scripts/scraper/ingest-cards'
import { reset } from '../helpers/db'

// La pagina indice del set ora e sempre riletta (maxAgeMs: 0, vedi fix 1):
// un `fetchImpl` finto serve lo stesso fixture al posto della rete, cosi i
// test restano isolati e veloci senza dover disabilitare la freschezza.
const FB01_HTML = readFileSync('tests/fixtures/list-fb01.html', 'utf8')
const PROMO_HTML = readFileSync('tests/fixtures/list-promo.html', 'utf8')
const FB02_HTML = readFileSync('tests/fixtures/list-fb02.html', 'utf8')
const fetchImpl = (async () => ({ ok: true, status: 200, text: async () => FB01_HTML }) as unknown as Response) as typeof fetch
const fetchImplFB02 = (async () => ({ ok: true, status: 200, text: async () => FB02_HTML }) as unknown as Response) as typeof fetch

// Instrada in base all'URL richiesto: serve a simulare DUE liste distinte
// (FB01 e Promo) nella stessa passata di ingestCards, senza rete.
const fetchImplDueListe = (async (url: string) =>
  ({
    ok: true,
    status: 200,
    text: async () => (url.includes('583901') ? PROMO_HTML : FB01_HTML),
  }) as unknown as Response) as typeof fetch

const codici = new Set(['FB01', 'FB11', 'FS01', 'SB01', 'ST01', 'PROMO', 'EVENT'])

beforeEach(reset)
afterAll(async () => {
  await reset()
  await prisma.$disconnect()
})

test('una carta trovata in Promo resta assegnata al set del suo prefisso', () => {
  expect(resolveSetCode('FB01-004', 'PROMO', codici)).toBe('FB01')
})

test('una carta senza prefisso corrispondente resta nel set dove è stata trovata', () => {
  expect(resolveSetCode('E-01', 'PROMO', codici)).toBe('PROMO')
  expect(resolveSetCode('FP-01', 'PROMO', codici)).toBe('PROMO')
})

test('una carta trovata nel proprio set resta lì', () => {
  expect(resolveSetCode('FB11-001', 'FB11', codici)).toBe('FB11')
})

/** Prepara un set reale e la sua pagina di lista in cache: nessuna rete. */
async function preparaFB01() {
  await prisma.set.create({
    data: { code: 'FB01', name: 'Awakened Pulse', type: 'BOOSTER', officialCategoryId: 583001 },
  })
  const cacheDir = await mkdtemp(join(tmpdir(), 'dbztcg-cache-'))
  const p = cachePath(listUrl(583001), cacheDir)
  await mkdir(dirname(p), { recursive: true })
  await writeFile(p, readFileSync('tests/fixtures/list-fb01.html', 'utf8'), 'utf8')
  return cacheDir
}

test('ingestCards è idempotente: la seconda passata non aggiunge righe', async () => {
  const cacheDir = await preparaFB01()

  await ingestCards({ cacheDir, fetchImpl })
  const carte = await prisma.card.count()
  const immagini = await prisma.cardImage.count()
  expect(carte).toBeGreaterThan(0)
  expect(immagini).toBeGreaterThan(0)

  await ingestCards({ cacheDir, fetchImpl })
  expect(await prisma.card.count()).toBe(carte)
  expect(await prisma.cardImage.count()).toBe(immagini)
})

test('una seconda passata non sovrascrive un cardType già corretto', async () => {
  const cacheDir = await preparaFB01()
  await ingestCards({ cacheDir, fetchImpl })

  // Simula ciò che farà il Task 8: correggere il segnaposto dal dettaglio.
  const primo = await prisma.card.findFirstOrThrow({ orderBy: { cardNo: 'asc' } })
  await prisma.card.update({ where: { id: primo.id }, data: { cardType: 'LEADER' } })

  await ingestCards({ cacheDir, fetchImpl })

  const dopo = await prisma.card.findUniqueOrThrow({ where: { id: primo.id } })
  expect(dopo.cardType).toBe('LEADER')
})

// FB01-004 e un caso reale: e una carta FB01 (Card.setId = FB01), ma i suoi
// alt-art _p1/_p2/_p3 sono stati pubblicati come Promo, non in FB01. Prima di
// `listedInSetId` questa distinzione non esisteva e la griglia di FB01
// mostrava anche le stampe Promo. Qui si simulano ENTRAMBE le liste (FB01 e
// Promo) nella stessa passata, cosi come accade in produzione.
test('le stampe di FB01-004 pubblicate come Promo vengono attribuite a PROMO, non a FB01', async () => {
  const fb01Set = await prisma.set.create({
    data: { code: 'FB01', name: 'Awakened Pulse', type: 'BOOSTER', officialCategoryId: 583001 },
  })
  const promoSet = await prisma.set.create({
    data: { code: 'PROMO', name: 'Promotion Card', type: 'PROMO', officialCategoryId: 583901 },
  })

  const cacheDir = await mkdtemp(join(tmpdir(), 'dbztcg-cache-'))
  for (const [officialCategoryId, html] of [
    [583001, FB01_HTML],
    [583901, PROMO_HTML],
  ] as const) {
    const p = cachePath(listUrl(officialCategoryId), cacheDir)
    await mkdir(dirname(p), { recursive: true })
    await writeFile(p, html, 'utf8')
  }

  await ingestCards({ cacheDir, fetchImpl: fetchImplDueListe })

  const card = await prisma.card.findUniqueOrThrow({ where: { cardNo: 'FB01-004' } })
  // La carta resta di FB01: `Card.setId` non e la stessa cosa di
  // `CardImage.listedInSetId`, e la riattribuzione delle stampe non deve
  // toccarla.
  expect(card.setId).toBe(fb01Set.id)

  const immagini = await prisma.cardImage.findMany({
    where: { cardId: card.id },
    orderBy: { variant: 'asc' },
  })
  const setPerVariante = Object.fromEntries(immagini.map((i) => [i.variant, i.listedInSetId]))

  expect(setPerVariante['']).toBe(fb01Set.id)
  expect(setPerVariante['_p1']).toBe(promoSet.id)
  expect(setPerVariante['_p2']).toBe(promoSet.id)
  expect(setPerVariante['_p3']).toBe(promoSet.id)
})

// FB02 e il caso segnalato dal proprietario: la sua lista ufficiale mette
// FB02-001 seguita subito dalla sua _p1, poi FB02-002...FB02-140, e infine
// QUATTRO stampe di ALTRI set (FB01-066_p1, FS01-15_p2, FS03-15_p2,
// FS04-16_p2) alle posizioni 160-163. Un ordinamento per numero di carta
// porta FB01-066_p1 in cima alla griglia, davanti al Leader di FB02. Qui si
// verifica che `posizione` preservi l'ordine del documento sorgente, che e
// gia corretto cosi com'e.
test('la lista di FB02 mantiene l\'ordine ufficiale: la _p1 segue subito la canonica, le stampe estranee restano in coda', async () => {
  await prisma.set.create({
    data: { code: 'FB02', name: 'Blazing Aura', type: 'BOOSTER', officialCategoryId: 583002 },
  })

  const cacheDir = await mkdtemp(join(tmpdir(), 'dbztcg-cache-'))
  const p = cachePath(listUrl(583002), cacheDir)
  await mkdir(dirname(p), { recursive: true })
  await writeFile(p, FB02_HTML, 'utf8')

  await ingestCards({ cacheDir, fetchImpl: fetchImplFB02 })

  const immagini = await prisma.cardImage.findMany({
    where: { side: 'FRONT' },
    orderBy: { posizione: 'asc' },
    include: { card: { select: { cardNo: true } } },
  })

  expect(immagini).toHaveLength(163)

  expect(immagini[0].card.cardNo).toBe('FB02-001')
  expect(immagini[0].variant).toBe('')
  expect(immagini[1].card.cardNo).toBe('FB02-001')
  expect(immagini[1].variant).toBe('_p1')

  const ultime = immagini.slice(-4).map((i) => `${i.card.cardNo}${i.variant}`)
  expect(ultime).toEqual(['FB01-066_p1', 'FS01-15_p2', 'FS03-15_p2', 'FS04-16_p2'])
})

test('rieseguire l\'upsert di una faccia non ne crea una seconda', async () => {
  const set = await prisma.set.create({
    data: { code: 'FB11', name: 'Brightness of Hope', type: 'BOOSTER', officialCategoryId: 583011 },
  })
  const card = await prisma.card.create({
    data: { cardNo: 'FB11-001', setId: set.id, cardType: 'LEADER' },
  })

  for (const power of [15000, 16000]) {
    await prisma.cardFace.upsert({
      where: { cardId_side: { cardId: card.id, side: 'FRONT' } },
      create: { cardId: card.id, side: 'FRONT', name: 'Son Goku', power, specifiedCost: [], skills: [] },
      update: { name: 'Son Goku', power, specifiedCost: [], skills: [] },
    })
  }

  const faces = await prisma.cardFace.findMany()
  expect(faces).toHaveLength(1)
  expect(faces[0].power).toBe(16000)
})
