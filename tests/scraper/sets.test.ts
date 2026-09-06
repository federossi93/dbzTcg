import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { parseSets, parseSetsDetailed } from '../../scripts/scraper/parsers/sets'

const html = readFileSync('tests/fixtures/cardlist.html', 'utf8')
const sets = parseSets(html)

test('trova tutte le 28 categorie ufficiali, con la composizione attesa', () => {
  expect(sets).toHaveLength(28)

  // Il totale da solo non dice COSA è cambiato; la composizione sì.
  const perFamiglia = sets.reduce<Record<string, number>>((acc, s) => {
    const famiglia = /^[A-Z]{2}\d{2}$/.test(s.code) ? s.code.slice(0, 2) : 'SPECIALI'
    acc[famiglia] = (acc[famiglia] ?? 0) + 1
    return acc
  }, {})

  expect(perFamiglia).toEqual({ FB: 11, FS: 12, SB: 2, ST: 1, SPECIALI: 2 })
})

test('assegna il tipo giusto in base al prefisso del codice', () => {
  const byCode = Object.fromEntries(sets.map((s) => [s.code, s]))

  expect(byCode.FB01).toMatchObject({
    name: 'BOOSTER PACK -AWAKENED PULSE-',
    type: 'BOOSTER',
    officialCategoryId: 583001,
  })
  expect(byCode.FS01.type).toBe('STARTER_DECK')
  expect(byCode.SB01.type).toBe('MANGA_BOOSTER')
  expect(byCode.ST01.type).toBe('STORY_BOOSTER')
})

test('mappa le due categorie senza codice fra parentesi', () => {
  const byCode = Object.fromEntries(sets.map((s) => [s.code, s]))

  expect(byCode.PROMO).toMatchObject({ name: 'Promotion Card', type: 'PROMO', officialCategoryId: 583901 })
  expect(byCode.EVENT).toMatchObject({ name: 'Release Event Pack', type: 'EVENT_PACK', officialCategoryId: 583902 })
})

test('il nome non contiene il codice fra parentesi quadre', () => {
  for (const s of sets) {
    expect(s.name).not.toMatch(/\[[A-Z]{2}\d{2}\]$/)
  }
})

test('i codici e gli id sono tutti distinti', () => {
  expect(new Set(sets.map((s) => s.code)).size).toBe(sets.length)
  expect(new Set(sets.map((s) => s.officialCategoryId)).size).toBe(sets.length)
})

// La voce "ALL" del menu ha data-val="". `Number("")` vale 0 e
// `Number.isInteger(0)` e vero: senza un test esplicito sulla stringa grezza
// verrebbe scambiata per una categoria con id 0.
test('la voce "ALL" (data-val vuoto) non produce un set con id 0', () => {
  expect(sets.some((s) => s.officialCategoryId === 0)).toBe(false)
  expect(html).toContain('data-val="" class="">ALL</a>')
})

test('una voce con formato non riconosciuto viene scartata ma segnalata, non fatta sparire in silenzio', () => {
  const conVoceIgnota = html.replace(
    '<li><a href="javascript:void(0);" data-val="" class="">ALL</a></li>',
    '<li><a href="javascript:void(0);" data-val="" class="">ALL</a></li>' +
      '<li><a href="javascript:void(0);" data-val="583999" class="">Nuova Categoria Sconosciuta</a></li>',
  )
  const { sets: setsAggiornati, scartate } = parseSetsDetailed(conVoceIgnota)

  expect(setsAggiornati).toHaveLength(sets.length)
  expect(scartate).toContainEqual({ label: 'Nuova Categoria Sconosciuta', officialCategoryId: 583999 })
})
