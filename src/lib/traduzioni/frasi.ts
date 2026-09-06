import { ripulisci } from '@/lib/traduzioni'
import archivio from './frasi.json'

/**
 * L'archivio è indicizzato per stringa inglese esatta, non per carta:
 * rieseguire la ingestion non invalida nulla, e nessun pattern può sbagliare
 * bersaglio come faceva la vecchia tabella di espressioni regolari.
 *
 * Le etichette restano in inglese dentro il valore memorizzato (`[On Play]`,
 * non `[Quando Entra]`): la loro resa avviene al render, così cambiarla non
 * costringe a riscrivere le voci.
 *
 * `null` quando la riga non è ancora tradotta: chi la mostra deve dichiararlo,
 * non arrangiarsi con una traduzione parziale.
 *
 * NON importare da un client component: il file JSON pesa quanto l'intero
 * catalogo delle traduzioni e finirebbe nel bundle del browser. La ricerca
 * avviene in `getSetWithCards`, che serve alla pagina solo le righe del set
 * aperto.
 */
export function traduciRiga(inglese: string): string | null {
  return (archivio as Record<string, string>)[ripulisci(inglese)] ?? null
}
