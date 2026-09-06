import { afterEach, expect, test, vi } from 'vitest'

const { chiedi } = await import('@/components/AnteprimaCarta')

function rispondi(esiti: (number | 'errore')[]) {
  const chiamate: string[] = []
  vi.stubGlobal('fetch', (url: string) => {
    chiamate.push(url)
    const esito = esiti[chiamate.length - 1] ?? 200
    if (esito === 'errore') return Promise.reject(new Error('rete caduta'))
    return Promise.resolve({
      ok: esito === 200,
      status: esito,
      json: () => Promise.resolve({ cardNo: 'X', nome: 'Carta' }),
    })
  })
  return chiamate
}

afterEach(() => vi.unstubAllGlobals())

/**
 * FP-022 e FP-023 esistono nell'elenco ufficiale ma non hanno scheda: il 404 è
 * una risposta definitiva e va ricordata, o si richiederebbe all'infinito ogni
 * volta che il mouse ci passa sopra.
 */
test('un 404 si ricorda: non si richiede due volte', async () => {
  const chiamate = rispondi([404, 404])

  expect(await chiedi('FP-022')).toBeNull()
  expect(await chiedi('FP-022')).toBeNull()
  expect(chiamate).toHaveLength(1)
})

/**
 * Il difetto: un 500 passeggero veniva ricordato come un 404, e quella carta
 * restava muta fino al ricaricamento della pagina.
 */
test('un 500 non si ricorda: il passaggio successivo riprova e riesce', async () => {
  const chiamate = rispondi([500, 200])

  expect(await chiedi('FB01-001')).toBeNull()
  expect(await chiedi('FB01-001')).toMatchObject({ nome: 'Carta' })
  expect(chiamate).toHaveLength(2)
})

test('una rete caduta non si ricorda', async () => {
  const chiamate = rispondi(['errore', 200])

  expect(await chiedi('FB01-002')).toBeNull()
  expect(await chiedi('FB01-002')).toMatchObject({ nome: 'Carta' })
  expect(chiamate).toHaveLength(2)
})

/** Due passaggi rapidi prima che la risposta arrivi devono condividerla. */
test('due richieste contemporanee sulla stessa carta diventano una', async () => {
  const chiamate = rispondi([200])

  const [a, b] = await Promise.all([chiedi('FB01-003'), chiedi('FB01-003')])

  expect(chiamate).toHaveLength(1)
  expect(a).toBe(b)
})
