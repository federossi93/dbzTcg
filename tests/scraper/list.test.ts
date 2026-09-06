import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { deriveImageMeta, parseCardList } from '../../scripts/scraper/parsers/list'

const fb01 = parseCardList(readFileSync('tests/fixtures/list-fb01.html', 'utf8'))
const promo = parseCardList(readFileSync('tests/fixtures/list-promo.html', 'utf8'))
const event = parseCardList(readFileSync('tests/fixtures/list-event.html', 'utf8'))

test('legge il conteggio dichiarato dal sito', () => {
  expect(fb01.expectedCount).toBe(163)
  expect(promo.expectedCount).toBe(731)
})

// list-event.html non e una griglia vuota: e la pagina di guardia del sito
// («Too many search results»). Il parser deve restituire una lista vuota
// invece di sollevare, perche quella categoria non e enumerabile.
test('una pagina senza griglia carte produce una lista vuota, non un errore', () => {
  expect(event.entries).toEqual([])
  expect(event.expectedCount).toBeNull()
})

test('separa lato e variante dal nome del file', () => {
  expect(deriveImageMeta('FB01-001', 'FB01-001_f.webp')).toEqual({ side: 'FRONT', variant: '' })
  expect(deriveImageMeta('FB01-001', 'FB01-001_f_p1.webp')).toEqual({ side: 'FRONT', variant: '_p1' })
  expect(deriveImageMeta('FB01-003', 'FB01-003.webp')).toEqual({ side: 'FRONT', variant: '' })
  expect(deriveImageMeta('FB01-004', 'FB01-004_p2.webp')).toEqual({ side: 'FRONT', variant: '_p2' })
  expect(deriveImageMeta('FB11-001', 'FB11-001_b.webp')).toEqual({ side: 'BACK', variant: '' })
  expect(deriveImageMeta('FB11-001', 'FB11-001_b_p1.webp')).toEqual({ side: 'BACK', variant: '_p1' })
})

test('rifiuta un nome file che non appartiene alla carta', () => {
  expect(() => deriveImageMeta('FB01-001', 'FB01-999.webp')).toThrow()
})

// A differenza di list-event.html (la pagina di guardia legittima), una
// pagina senza griglia carte E senza conteggio che NON porta il testo di
// guardia e un segnale di markup cambiato: deve far fallire il parser, non
// restituire una lista vuota che verify scambierebbe per completezza.
test('una pagina senza griglia, senza conteggio e senza testo di guardia solleva un errore', () => {
  const html = '<html><body><div class="somethingElse">nessuna carta qui</div></body></html>'
  expect(() => parseCardList(html)).toThrow(/markup del sito cambiato/)
})

test('il Leader FB01-001 ha la base e un alt-art, entrambi fronte', () => {
  const voci = fb01.entries.filter((e) => e.cardNo === 'FB01-001')

  expect(voci.map((v) => v.variant).sort()).toEqual(['', '_p1'])
  expect(voci.every((v) => v.side === 'FRONT')).toBe(true)
  expect(voci[0].name).toBe('Son Goku')
})

test('gli URL immagine sono assoluti e puntano alla cartella ufficiale', () => {
  const voce = fb01.entries.find((e) => e.cardNo === 'FB01-003')!

  expect(voce.sourceUrl).toBe('https://www.dbs-cardgame.com/fw/images/cards/card/en/FB01-003.webp')
})

test('la categoria Promo contribuisce solo varianti, mai l\'immagine base', () => {
  const voci = promo.entries.filter((e) => e.cardNo === 'FB01-004')

  expect(voci.length).toBeGreaterThan(0)
  expect(voci.map((v) => v.variant).sort()).toEqual(['_p1', '_p2', '_p3'])
  expect(voci.some((v) => v.variant === '')).toBe(false)
})

test('il nome della carta non include il codice', () => {
  for (const e of fb01.entries) {
    expect(e.name.startsWith(e.cardNo)).toBe(false)
    expect(e.name.length).toBeGreaterThan(0)
  }
})
