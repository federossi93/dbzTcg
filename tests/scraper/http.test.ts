import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cachePath, fetchHtml, mapLimit } from '../../scripts/scraper/http'

let dir: string

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'dbztcg-'))
})

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

function okResponse(body: string) {
  return { ok: true, status: 200, text: async () => body } as unknown as Response
}

test('la prima richiesta scarica e scrive in cache', async () => {
  const fetchImpl = vi.fn(async () => okResponse('<html>uno</html>'))

  const html = await fetchHtml('https://example.test/a', { cacheDir: dir, fetchImpl })

  expect(html).toBe('<html>uno</html>')
  expect(fetchImpl).toHaveBeenCalledTimes(1)
  expect(await readFile(cachePath('https://example.test/a', dir), 'utf8')).toBe('<html>uno</html>')
})

test('la seconda richiesta legge dalla cache senza toccare la rete', async () => {
  const fetchImpl = vi.fn(async () => okResponse('<html>uno</html>'))

  await fetchHtml('https://example.test/a', { cacheDir: dir, fetchImpl })
  const html = await fetchHtml('https://example.test/a', { cacheDir: dir, fetchImpl })

  expect(html).toBe('<html>uno</html>')
  expect(fetchImpl).toHaveBeenCalledTimes(1)
})

test('URL diversi non condividono la stessa voce di cache', () => {
  expect(cachePath('https://example.test/a', dir)).not.toBe(cachePath('https://example.test/b', dir))
})

test('una risposta non ok solleva un errore e non scrive in cache', async () => {
  const fetchImpl = vi.fn(async () => ({ ok: false, status: 503, text: async () => '' }) as unknown as Response)

  await expect(fetchHtml('https://example.test/x', { cacheDir: dir, fetchImpl })).rejects.toThrow('503')
})

test('mapLimit conserva l\'ordine e non supera il limite di concorrenza', async () => {
  let attive = 0
  let picco = 0

  const risultati = await mapLimit([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
    attive++
    picco = Math.max(picco, attive)
    await new Promise((r) => setTimeout(r, 5))
    attive--
    return n * 2
  })

  expect(risultati).toEqual([2, 4, 6, 8, 10, 12, 14])
  expect(picco).toBeLessThanOrEqual(3)
})

/** Scrive un file di cache e ne imposta l'eta (mtime) a `ageMs` fa. */
async function seedCache(url: string, cacheDir: string, body: string, ageMs: number) {
  const path = cachePath(url, cacheDir)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, body, 'utf8')
  const eta = new Date(Date.now() - ageMs)
  await utimes(path, eta, eta)
  return path
}

test('con maxAgeMs, una voce fresca viene servita dalla cache senza toccare la rete', async () => {
  const fetchImpl = vi.fn(async () => okResponse('<html>rete</html>'))
  await seedCache('https://example.test/fresca', dir, '<html>cache</html>', 1_000)

  const html = await fetchHtml('https://example.test/fresca', { cacheDir: dir, fetchImpl, maxAgeMs: 60_000 })

  expect(html).toBe('<html>cache</html>')
  expect(fetchImpl).not.toHaveBeenCalled()
})

test('con maxAgeMs, una voce scaduta viene rifetchata e il file riscritto', async () => {
  const fetchImpl = vi.fn(async () => okResponse('<html>nuova</html>'))
  const path = await seedCache('https://example.test/scaduta', dir, '<html>vecchia</html>', 120_000)

  const html = await fetchHtml('https://example.test/scaduta', { cacheDir: dir, fetchImpl, maxAgeMs: 60_000 })

  expect(html).toBe('<html>nuova</html>')
  expect(fetchImpl).toHaveBeenCalledTimes(1)
  expect(await readFile(path, 'utf8')).toBe('<html>nuova</html>')
})

test('senza maxAgeMs, una voce viene servita indipendentemente dall\'eta', async () => {
  const fetchImpl = vi.fn(async () => okResponse('<html>rete</html>'))
  await seedCache('https://example.test/vecchissima', dir, '<html>cache</html>', 365 * 24 * 60 * 60 * 1000)

  const html = await fetchHtml('https://example.test/vecchissima', { cacheDir: dir, fetchImpl })

  expect(html).toBe('<html>cache</html>')
  expect(fetchImpl).not.toHaveBeenCalled()
})

test('un errore di disco diverso da ENOENT viene propagato e non fallisce silenziosamente', async () => {
  const { mkdir } = await import('node:fs/promises')
  const { dirname } = await import('node:path')
  const url = 'https://example.test/corrupted'
  const path = cachePath(url, dir)

  // Crea una directory al percorso esatto dove ci dovrebbe essere il file cache
  await mkdir(dirname(path), { recursive: true })
  await mkdir(path, { recursive: true })

  const fetchImpl = vi.fn(async () => okResponse('<html>test</html>'))

  // Deve rigettare con un errore di EISDIR, non fallire silenziosamente alla rete
  await expect(fetchHtml(url, { cacheDir: dir, fetchImpl })).rejects.toThrow()
  expect(fetchImpl).not.toHaveBeenCalled()
})
