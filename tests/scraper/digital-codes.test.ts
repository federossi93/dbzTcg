import { expect, test } from 'vitest'
import { parseDigitalCodes } from '../../scripts/scraper/ingest-digital-codes'

test('estrae solo gli ID disponibili e normalizza le varianti', () => {
  expect(parseDigitalCodes({ data: [
    { card_number: 'FB01-001', digital_card_code: '101' },
    { card_number: 'FB01-002_PR', digital_card_code: '102' },
    { card_number: 'FB01-003', digital_card_code: null },
  ] })).toEqual(new Map([['FB01-001', '101'], ['FB01-002', '102']]))
})

test('rifiuta una risposta di forma inattesa', () => {
  expect(() => parseDigitalCodes({ error: 'no' })).toThrow('non valida')
})
