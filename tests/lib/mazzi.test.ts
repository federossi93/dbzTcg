import { beforeAll, expect, test } from 'vitest'

const archivio = new Map<string, string>()

beforeAll(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => archivio.get(k) ?? null,
      setItem: (k: string, v: string) => void archivio.set(k, v),
    },
  })
})

const { creaMazzo, salvaMazzo, eliminaMazzo, leggiMazzi } = await import('@/lib/mazzi')

test('un mazzo creato si ritrova dopo il ricaricamento', () => {
  const m = creaMazzo('Rosso aggro')
  expect(leggiMazzi().map((x) => x.id)).toContain(m.id)
  expect(JSON.parse(archivio.get('dbztcg:mazzi')!)).toHaveLength(1)
})

test('salvare aggiorna la data e non duplica la voce', () => {
  const m = creaMazzo('Blu')
  salvaMazzo({ ...m, carte: { 'FB01-020': 2 } })
  const salvati = leggiMazzi().filter((x) => x.id === m.id)
  expect(salvati).toHaveLength(1)
  expect(salvati[0]!.carte).toEqual({ 'FB01-020': 2 })
})

test('eliminare toglie solo quello indicato', () => {
  const a = creaMazzo('A')
  const b = creaMazzo('B')
  eliminaMazzo(a.id)
  const id = leggiMazzi().map((x) => x.id)
  expect(id).not.toContain(a.id)
  expect(id).toContain(b.id)
})

/**
 * `getSnapshot` deve restituire lo STESSO riferimento finché nulla cambia, o
 * `useSyncExternalStore` fa rientrare React in render all'infinito.
 */
test('la lettura restituisce un riferimento stabile fra due modifiche', () => {
  const prima = leggiMazzi()
  expect(leggiMazzi()).toBe(prima)
  creaMazzo('C')
  expect(leggiMazzi()).not.toBe(prima)
})
