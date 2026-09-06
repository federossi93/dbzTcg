import { expect, test } from 'vitest'
import type { Printing } from '@/lib/queries/cards'
import { filtra, FILTRI_VUOTI, normalizza, punteggioNome, suggerimenti } from '@/lib/search'

// Solo i campi che la ricerca legge davvero: il resto di `Printing` viene dal
// database e non ha voce in capitolo qui.
function stampa(
  cardNo: string,
  name: string,
  color: string | null,
  cardType: string,
  cost: number | null,
  extra: { rarity?: string | null; tratti?: string[] } = {},
) {
  return {
    card: { cardNo, cardType, rarity: extra.rarity ?? null },
    image: { variant: '' },
    isAlternate: false,
    front: { name, color, cost, tratti: extra.tratti ?? [] },
  } as unknown as Printing
}

const catalogo = [
  stampa('FB01-001', 'Son Goku', 'Red', 'LEADER', null),
  stampa('FB01-011', 'Vegeta', 'Blue', 'BATTLE', 3, { rarity: 'SR', tratti: ['Saiyan'] }),
  stampa('FB01-042', 'Son Gohan', 'Green', 'BATTLE', 1, { rarity: 'C', tratti: ['Saiyan', 'Earthling'] }),
  stampa('FB02-100', 'Frieza, Galactic Emperor', 'Yellow', 'BATTLE', 5),
  stampa('FB02-101', 'Energy Marker', null, 'ENERGY_MARKER', null),
  stampa('PB01-01', 'Jaco', 'ALL', 'EXTRA', 2),
]

const soloNomi = (ps: Printing[]) => ps.map((p) => p.front!.name)

test('il seriale si cerca con o senza trattino', () => {
  expect(normalizza('FB01-001')).toBe('fb01001')
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, query: 'fb01-001' }))).toEqual(['Son Goku'])
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, query: 'fb01001' }))).toEqual(['Son Goku'])
})

test('i refusi comuni trovano comunque la carta', () => {
  // Lettera raddoppiata, lettera mancante, spazio mancante.
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, query: 'vegetta' }))).toEqual(['Vegeta'])
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, query: 'sn goku' }))).toEqual(['Son Goku'])
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, query: 'songohan' }))).toEqual(['Son Gohan'])
})

test('sotto i 4 caratteri la tolleranza ai refusi resta spenta', () => {
  // "sg" è una sottosequenza di mezzo catalogo: senza la soglia, cercare due
  // lettere restituirebbe tutto invece di niente.
  expect(filtra(catalogo, { ...FILTRI_VUOTI, query: 'sg' })).toHaveLength(0)
})

test('i filtri si combinano fra loro e con la ricerca', () => {
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, colori: ['Blue'] }))).toEqual(['Vegeta', 'Jaco'])
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, tipi: ['BATTLE'], costi: [1, 3] }))).toEqual([
    'Vegeta',
    'Son Gohan',
  ])
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, colori: ['Red'], query: 'goku' }))).toEqual(['Son Goku'])
})

test('una carta ALL compare sotto qualunque filtro di colore', () => {
  for (const colore of ['Red', 'Blue', 'Green', 'Yellow', 'Black']) {
    expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, colori: [colore] }))).toContain('Jaco')
  }
})

test('una carta senza costo resta fuori da un filtro di costo', () => {
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, costi: [1, 2, 3, 5] }))).not.toContain('Energy Marker')
})

test('i suggerimenti mettono prima i nomi che iniziano con la query', () => {
  expect(punteggioNome('son', 'Son Goku')).toBe(0)
  expect(punteggioNome('goku', 'Son Goku')).toBe(1)
  expect(punteggioNome('vegetta', 'Vegeta')).toBe(2)
  expect(punteggioNome('piccolo', 'Son Goku')).toBeNull()

  expect(suggerimenti(catalogo, 'son')).toEqual(['Son Gohan', 'Son Goku'])
  // Un nome scritto male deve comunque proporre quello giusto: è tutto il
  // punto del suggerimento.
  expect(suggerimenti(catalogo, 'frieza galatic')).toEqual(['Frieza, Galactic Emperor'])
})

test('una query troppo corta non propone nulla', () => {
  expect(suggerimenti(catalogo, 's')).toEqual([])
})

test('il filtro di possesso guarda la STAMPA, non la carta', () => {
  const possedute = new Set(['FB01-011'])

  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, possesso: 'possedute' }, possedute))).toEqual(['Vegeta'])
  expect(filtra(catalogo, { ...FILTRI_VUOTI, possesso: 'mancanti' }, possedute)).toHaveLength(catalogo.length - 1)
})

test('senza insieme delle possedute, «possedute» non mostra nulla e «tutte» tutto', () => {
  expect(filtra(catalogo, { ...FILTRI_VUOTI, possesso: 'possedute' })).toHaveLength(0)
  expect(filtra(catalogo, FILTRI_VUOTI)).toHaveLength(catalogo.length)
})

test('rarità e tratti filtrano in OR, come i colori', () => {
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, rarita: ['SR'] }))).toEqual(['Vegeta'])
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, tratti: ['Saiyan'] }))).toEqual(['Vegeta', 'Son Gohan'])
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, tratti: ['Earthling'] }))).toEqual(['Son Gohan'])
})

test('le carte senza rarità non le prende nessun chip', () => {
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, rarita: ['C'] }))).toEqual(['Son Gohan'])
})

test('l\u2019insieme della ricerca nel testo interseca gli altri filtri', () => {
  const perTesto = new Set(['FB01-011', 'FB01-042'])

  expect(soloNomi(filtra(catalogo, FILTRI_VUOTI, undefined, perTesto))).toEqual(['Vegeta', 'Son Gohan'])
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, rarita: ['SR'] }, undefined, perTesto))).toEqual(['Vegeta'])
})
