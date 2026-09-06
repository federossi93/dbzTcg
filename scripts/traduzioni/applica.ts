import { readFileSync, writeFileSync } from 'node:fs'
import { prisma } from '@/lib/prisma'
import { ripulisci } from '@/lib/traduzioni'
import { verifica } from '@/lib/traduzioni/verifica'
import { coda } from './coda'

/**
 * Applica un lotto di traduzioni allineandole alla coda di `mancanti.ts`, che
 * è deterministica per costruzione (vedi `coda.ts`). Chi traduce fornisce solo
 * le stringhe italiane, in ordine: la chiave inglese non va ricopiata, e
 * quindi non può essere ricopiata male.
 *
 * Un disallineamento non passa inosservato: se una traduzione finisce sulla
 * riga sbagliata, numeri, etichette e nomi propri smettono di combaciare e il
 * validatore blocca l'intero lotto. Nessuna scrittura parziale — o entra
 * tutto, o non entra niente e si legge cosa correggere.
 *
 *   npx tsx scripts/traduzioni/applica.ts lotto.json
 *   lotto.json = ["prima traduzione", "seconda", ...]
 */
const percorso = process.argv[2]
if (!percorso) throw new Error('uso: applica.ts <file.json con array di traduzioni>')

const traduzioni = JSON.parse(readFileSync(percorso, 'utf8')) as string[]

const { mancanti, totale } = await coda()

if (traduzioni.length > mancanti.length)
  throw new Error(`il lotto ha ${traduzioni.length} voci ma in coda ne restano ${mancanti.length}`)

const problemi: string[] = []
const nuove: [string, string][] = []
traduzioni.forEach((italiano, i) => {
  // La chiave si normalizza come la normalizza la lettura: la fonte contiene
  // entità HTML sfuggite all'ingestion (`＆#039;`, `＆lt;`) e salvare la forma
  // grezza renderebbe la voce irraggiungibile per sempre.
  const inglese = ripulisci(mancanti[i]![0])
  const guasti = verifica(inglese, italiano)
  if (guasti.length) problemi.push(`[${i}] ${inglese.slice(0, 70)}…\n      ${guasti.join('; ')}`)
  nuove.push([inglese, italiano])
})

if (problemi.length) {
  console.error(`${problemi.length} voci da correggere su ${traduzioni.length}:\n`)
  console.error(problemi.join('\n'))
  await prisma.$disconnect()
  process.exit(1)
}

const archivio = JSON.parse(readFileSync('src/lib/traduzioni/frasi.json', 'utf8')) as Record<string, string>
for (const [en, it] of nuove) archivio[en] = it
writeFileSync('src/lib/traduzioni/frasi.json', JSON.stringify(archivio, null, 2) + '\n')

const coperte = mancanti.slice(0, traduzioni.length).reduce((a, [, c]) => a + c, 0)
console.log(`aggiunte ${nuove.length} voci, tutte verificate`)
console.log(`righe coperte da questo lotto: ${coperte} su ${totale}`)
await prisma.$disconnect()
