import { prisma } from '@/lib/prisma'
import { traduciRiga } from '@/lib/traduzioni/frasi'

/**
 * La coda di traduzione, condivisa da `mancanti.ts` (che la stampa) e
 * `applica.ts` (che vi allinea un lotto per posizione). Vive in un posto solo
 * perché i due script DEVONO vedere lo stesso ordine: se divergessero, le
 * traduzioni finirebbero sulle righe sbagliate.
 *
 * L'ordine è deterministico per costruzione, non per fortuna:
 * `orderBy` esplicito sulla lettura (senza, Postgres non garantisce nulla e
 * l'ordine cambia dopo una re-ingestion) e tie-break alfabetico a parità di
 * frequenza, che di pareggi ne ha a centinaia — tutte le righe usate da una
 * carta sola.
 */
export async function coda() {
  const facce = await prisma.cardFace.findMany({ select: { skills: true }, orderBy: { id: 'asc' } })

  const frequenza = new Map<string, number>()
  for (const f of facce) for (const s of f.skills) frequenza.set(s, (frequenza.get(s) ?? 0) + 1)

  const totale = [...frequenza.values()].reduce((a, b) => a + b, 0)
  const mancanti = [...frequenza]
    .filter(([s]) => !traduciRiga(s))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const coperte = totale - mancanti.reduce((a, [, c]) => a + c, 0)

  return { mancanti, totale, coperte }
}
