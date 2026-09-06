import { createHash } from 'node:crypto'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

export const BASE_URL = 'https://www.dbs-cardgame.com/fw/en/cardlist/'
export const USER_AGENT = 'dbztcg-catalog/1.0 (personal project)'
export const DEFAULT_CACHE_DIR = '.cache'
export const MAX_CONCURRENCY = 5
// Pausa dopo ogni richiesta di rete (mai su un colpo di cache): la spec
// promette "concorrenza limitata a 5 richieste con una breve pausa" — senza
// questa attesa, 5 worker concorrenti martellano il sito senza tregua.
export const PAUSA_MS = 150

export function cachePath(url: string, cacheDir: string = DEFAULT_CACHE_DIR): string {
  const hash = createHash('sha1').update(url).digest('hex')
  return join(cacheDir, hash.slice(0, 2), `${hash}.html`)
}

export async function fetchHtml(
  url: string,
  opts: { cacheDir?: string; fetchImpl?: typeof fetch; maxAgeMs?: number } = {},
): Promise<string> {
  const cacheDir = opts.cacheDir ?? DEFAULT_CACHE_DIR
  const fetchImpl = opts.fetchImpl ?? fetch
  const path = cachePath(url, cacheDir)

  try {
    // Le pagine indice (elenco set, elenco carte per set) devono poter
    // scadere: sono le uniche 29 richieste su ~2600 che dicono se il sito ha
    // pubblicato qualcosa di nuovo. Le pagine di dettaglio restano in cache
    // per sempre — una carta stampata non cambia — quindi qui `maxAgeMs`
    // resta assente e il comportamento è quello di sempre.
    if (opts.maxAgeMs !== undefined) {
      const info = await stat(path)
      if (Date.now() - info.mtimeMs > opts.maxAgeMs) {
        throw Object.assign(new Error('cache scaduta'), { code: 'ENOENT' })
      }
    }
    return await readFile(path, 'utf8')
  } catch (err) {
    // Solo l'assenza del file (o la scadenza, sopra) è un cache miss.
    // Qualunque altro errore di disco va propagato: la cache non viene
    // altrimenti mai invalidata, quindi un guasto silenzioso rimanderebbe
    // quell'URL in rete per sempre, senza segnale.
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
  }

  const res = await fetchImpl(url, { headers: { 'user-agent': USER_AGENT } })
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} su ${url}`)
  }

  const html = await res.text()
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, html, 'utf8')
  await new Promise((r) => setTimeout(r, PAUSA_MS))
  return html
}

export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0

  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const i = next++
      if (i >= items.length) return
      results[i] = await fn(items[i], i)
    }
  })

  await Promise.all(workers)
  return results
}
