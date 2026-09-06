import { beforeAll, expect, test } from 'vitest'

// La collezione parla solo con localStorage, che in ambiente node non esiste:
// un finto archivio in memoria basta a verificare che ciò che viene spuntato
// sopravviva davvero al salvataggio, che è tutto il punto del modulo.
const archivio = new Map<string, string>()

beforeAll(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => archivio.get(k) ?? null,
      setItem: (k: string, v: string) => void archivio.set(k, v),
    },
  })
})

const { commutaPossesso, idStampa } = await import('@/lib/collezione')

const salvato = () => JSON.parse(archivio.get('dbztcg:collezione') ?? '[]') as string[]

test("l'art alternativa si possiede separatamente dalla canonica", () => {
  expect(idStampa('FB01-001', '')).toBe('FB01-001')
  expect(idStampa('FB01-001', '_p1')).toBe('FB01-001_p1')
})

test('una spunta si salva, una seconda la toglie', () => {
  commutaPossesso('FB01-001')
  commutaPossesso('FB01-001_p1')
  expect(salvato().sort()).toEqual(['FB01-001', 'FB01-001_p1'])

  commutaPossesso('FB01-001')
  expect(salvato()).toEqual(['FB01-001_p1'])
})
