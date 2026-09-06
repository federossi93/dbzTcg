import { expect, test } from 'vitest'
import { coloreDiFaccia } from '@/lib/colore'

test('il colore dichiarato vince sempre', () => {
  expect(coloreDiFaccia({ color: 'Red', specifiedCost: ['G'] })).toBe('Red')
})

/**
 * Sette carte hanno `color = null` perché il sito le pubblica con
 * `data-color="no-color"`. La corrispondenza simbolo→colore è verificata su
 * 2.131 osservazioni del catalogo: nessun simbolo mappa su due colori.
 */
test('senza colore dichiarato lo ricava dal costo specificato', () => {
  expect(coloreDiFaccia({ color: null, specifiedCost: ['R'] })).toBe('Red')
  expect(coloreDiFaccia({ color: null, specifiedCost: ['G', 'G', 'G'] })).toBe('Green')
  expect(coloreDiFaccia({ color: null, specifiedCost: ['U'] })).toBe('Blue')
  expect(coloreDiFaccia({ color: null, specifiedCost: ['B'] })).toBe('Black')
  expect(coloreDiFaccia({ color: null, specifiedCost: ['Y'] })).toBe('Yellow')
})

/** FP-022 e FP-023 non hanno faccia: niente da ricavare, e va detto. */
test('senza colore né costo resta null invece di inventare', () => {
  expect(coloreDiFaccia({ color: null, specifiedCost: [] })).toBeNull()
})

/** Un costo di due colori diversi non identifica un colore: meglio null. */
test('un costo ambiguo non produce un colore a caso', () => {
  expect(coloreDiFaccia({ color: null, specifiedCost: ['R', 'G'] })).toBeNull()
})
