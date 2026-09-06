import { expect, test } from 'vitest'
import { esportaMazzo } from '@/lib/esporta-mazzo'

const leader = { cardNo: 'FB01-001', nome: 'Son Goku', digitalCode: '101' }
const catalogo = new Map([
  ['FB01-005', { cardNo: 'FB01-005', nome: 'Whis', digitalCode: '105' }],
  ['FS01-03', { cardNo: 'FS01-03', nome: 'Master Roshi', digitalCode: '1003' }],
])

test('esporta il formato del client digitale con nome, ID e carte ordinate', () => {
  expect(esportaMazzo({
    nome: 'Universo 7',
    leader: 'FB01-001',
    carte: { 'FS01-03': 4, 'FB01-005': 2 },
  }, leader, catalogo)).toBe(
    'Name (Universo 7)\n1 FB01-001 Son Goku (101)\n2 FB01-005 Whis (105)\n4 FS01-03 Master Roshi (1003)',
  )
})

test('non esporta un codice parziale quando manca un ID digitale', () => {
  expect(esportaMazzo({
    nome: 'Prova',
    leader: 'FB01-001',
    carte: { 'FP-999': 1 },
  }, leader, catalogo)).toBeNull()
})
