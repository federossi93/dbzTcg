import type { CartaDelPool } from '@/lib/queries/mazzo'
import { normalizza } from '@/lib/search'

/** Le Extra dopo le Battle: il loro posto è in fondo, non sparse fra le altre. */
const GRUPPO: Record<string, number> = { BATTLE: 0, EXTRA: 1 }

/**
 * Le pastiglie del filtro. L'ultima è un secchio: le carte da 8 e da 9 sono
 * otto in tutto il catalogo e non meritano due pastiglie, ma senza di essa
 * premerle tutte mostrerebbe MENO carte che non premerne nessuna.
 */
export const COSTI = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const
export const COSTO_MASSIMO = 8

export const TIPI_POOL = ['BATTLE', 'EXTRA'] as const

export type FiltriPool = { query: string; costi: number[]; tipi: string[] }

export const FILTRI_POOL_VUOTI: FiltriPool = { query: '', costi: [], tipi: [] }

/**
 * L'ordine in cui si costruisce un mazzo: per costo crescente, con le Extra in
 * fondo. È la convenzione del gioco stesso — la versione digitale ordina la
 * mano per costo e ha un'impostazione dedicata a dove mettere le Extra.
 *
 * L'ordine per espansione, che era quello di prima, racconta quando una carta
 * è uscita; costruendo un mazzo interessa invece quanto costa.
 */
export function ordinaPool(pool: CartaDelPool[]): CartaDelPool[] {
  return [...pool].sort((a, b) => {
    const gruppo = (GRUPPO[a.tipo] ?? 2) - (GRUPPO[b.tipo] ?? 2)
    if (gruppo !== 0) return gruppo
    // Le carte davvero prive di costo vanno in coda al proprio gruppo, non in
    // testa, che è dove le manderebbe un `?? 0`.
    const costo = (a.costo ?? Infinity) - (b.costo ?? Infinity)
    if (costo !== 0) return costo
    return a.cardNo.localeCompare(b.cardNo)
  })
}

/** Un filtro vuoto non filtra: nessuna pastiglia premuta vuol dire «tutte». */
export function filtraPool(pool: CartaDelPool[], f: FiltriPool): CartaDelPool[] {
  const q = normalizza(f.query.trim())
  return pool.filter((c) => {
    if (f.costi.length > 0) {
      // La pastiglia 8 vale «8 o più». Le carte senza costo non le prende
      // nessuna pastiglia, ed è giusto: non hanno un costo da filtrare.
      const secchio = c.costo === null ? null : Math.min(c.costo, COSTO_MASSIMO)
      if (secchio === null || !f.costi.includes(secchio)) return false
    }
    if (f.tipi.length > 0 && !f.tipi.includes(c.tipo)) return false
    if (q && !normalizza(c.cardNo).includes(q) && !normalizza(c.nome).includes(q)) return false
    return true
  })
}
