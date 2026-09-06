import { prisma } from '@/lib/prisma'
import { coda } from './coda'

/**
 * La coda di lavoro, in ordine di frequenza decrescente: tradurre dall'alto
 * significa che ogni lotto vale il massimo di righe visibili possibile.
 * Stampa anche la copertura, che è l'unica misura di avanzamento che conti.
 *
 *   npm run traduzioni:mancanti      solo la copertura
 *   npm run traduzioni:mancanti 40   più le prossime 40 da tradurre
 */
const quante = Number(process.argv[2] ?? 0)
const { mancanti, totale, coperte } = await coda()

console.log(`copertura: ${coperte}/${totale} righe = ${Math.round((coperte / totale) * 100)}%`)
console.log(`testi distinti da tradurre: ${mancanti.length}`)
if (quante > 0) console.log()
for (const [testo, conteggio] of mancanti.slice(0, quante)) {
  console.log(`${JSON.stringify(testo)}  — ${conteggio} carte`)
}

await prisma.$disconnect()
