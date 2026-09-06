import { mkdtemp } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, expect, test } from 'vitest'
import { prisma } from '@/lib/prisma'
import { ingestCards } from '../../scripts/scraper/ingest-cards'
import { valutaRiga, verify, type SetReport } from '../../scripts/scraper/verify'
import { reset } from '../helpers/db'

const FB01_HTML = readFileSync('tests/fixtures/list-fb01.html', 'utf8')
const PROMO_HTML = readFileSync('tests/fixtures/list-promo.html', 'utf8')

const fetchImplDueListe = (async (url: string) =>
  ({
    ok: true,
    status: 200,
    text: async () => (url.includes('583901') ? PROMO_HTML : FB01_HTML),
  }) as unknown as Response) as typeof fetch

beforeEach(reset)
afterAll(async () => {
  await reset()
  await prisma.$disconnect()
})

const rigaBase: SetReport = { code: 'FB01', dichiarato: 163, voci: 163, presenti: 163, mancanti: [], attribuite: 163 }

// Questo controllo era impossibile prima di `listedInSetId`: una carta pubblicata
// altrove finiva conteggiata (per `Card.setId`) nel set sbagliato senza che
// nulla se ne accorgesse. Ora verify puo confrontare quante stampe FRONT sono
// attribuite a un set nel database con quante la sua lista ne dichiara.
test('un set con piu stampe attribuite di quante dichiarate e un problema', () => {
  const r: SetReport = { ...rigaBase, attribuite: 224 }
  expect(valutaRiga(r).problema).toBe(true)
})

test('un set con meno stampe attribuite di quante dichiarate e un problema', () => {
  const r: SetReport = { ...rigaBase, attribuite: 100 }
  expect(valutaRiga(r).problema).toBe(true)
})

test('un set con attribuzione esatta non e un problema', () => {
  expect(valutaRiga(rigaBase).problema).toBe(false)
})

test('un set non enumerabile non diventa un problema per via dell\'attribuzione', () => {
  const r: SetReport = { code: 'EVENT', dichiarato: null, voci: 0, presenti: 0, mancanti: [], attribuite: 999 }
  const stato = valutaRiga(r)
  expect(stato.nonEnumerabile).toBe(true)
  expect(stato.problema).toBe(false)
})

test('dopo ingestCards, le stampe attribuite a FB01 e a Promo combaciano con le rispettive liste', async () => {
  await prisma.set.create({ data: { code: 'FB01', name: 'Awakened Pulse', type: 'BOOSTER', officialCategoryId: 583001 } })
  await prisma.set.create({ data: { code: 'PROMO', name: 'Promotion Card', type: 'PROMO', officialCategoryId: 583901 } })

  // cacheDir dedicato: sia ingestCards sia verify rileggono sempre le liste
  // (maxAgeMs: 0), quindi senza un cacheDir isolato il test scriverebbe le
  // fixture nella cache REALE del progetto, alle stesse chiavi delle liste
  // di produzione.
  const cacheDir = await mkdtemp(join(tmpdir(), 'dbztcg-cache-'))
  await ingestCards({ cacheDir, fetchImpl: fetchImplDueListe })
  const righe = await verify({ cacheDir, fetchImpl: fetchImplDueListe })

  const fb01 = righe.find((r) => r.code === 'FB01')!
  const promo = righe.find((r) => r.code === 'PROMO')!

  expect(fb01.attribuite).toBe(fb01.voci)
  expect(promo.attribuite).toBe(promo.voci)
  expect(valutaRiga(fb01).problema).toBe(false)
  expect(valutaRiga(promo).problema).toBe(false)
})
