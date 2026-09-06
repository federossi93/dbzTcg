import { expect, test, vi } from 'vitest'

// `cookies()` di next/headers esiste solo dentro una richiesta: qui si finge,
// perché quello che si vuole provare è la lettura, non l'infrastruttura.
let valore: string | undefined
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (n: string) => (n === 'dbztcg_lingua' && valore ? { value: valore } : undefined) }),
}))

const { linguaDaCookie, testiServer } = await import('@/lib/testi/server')
const { it: testiIt } = await import('@/lib/testi/it')
const { en } = await import('@/lib/testi/en')

test('il cookie decide la lingua che il server rende', async () => {
  valore = 'en'
  expect(await linguaDaCookie()).toBe('en')
  expect(await testiServer()).toBe(en)

  valore = 'it'
  expect(await linguaDaCookie()).toBe('it')
  expect(await testiServer()).toBe(testiIt)
})

/**
 * Chi arriva la prima volta non ha cookie, e un cookie manomesso non deve
 * rendere una pagina senza testi: in entrambi i casi si ripiega sull'italiano.
 */
test('senza cookie, o con un valore che non conosciamo, si resta in italiano', async () => {
  valore = undefined
  expect(await linguaDaCookie()).toBe('it')

  valore = 'de'
  expect(await linguaDaCookie()).toBe('it')
  expect(await testiServer()).toBe(testiIt)
})
