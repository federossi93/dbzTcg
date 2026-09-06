'use client'

import { useSyncExternalStore } from 'react'

const CHIAVE = 'dbztcg:collezione'

// L'identità di possesso (la STAMPA, non la carta) vive in search.ts, che
// deve restare importabile dal server: qui la si ri-esporta per i componenti.
export { idStampa } from '@/lib/search'

/**
 * La collezione vive nel localStorage del browser: è la raccolta di una
 * persona su un dispositivo, e questo catalogo non ha né account né server a
 * cui appoggiarla.
 *
 * ponytail: niente sincronizzazione fra dispositivi né backup. Servono un
 * account e una tabella il giorno in cui la collezione deve seguire chi la
 * possiede altrove.
 */
let posseduti = new Set<string>()
let caricato = false
const ascoltatori = new Set<() => void>()

function carica() {
  if (caricato) return
  caricato = true
  try {
    const grezzo = localStorage.getItem(CHIAVE)
    if (grezzo) posseduti = new Set(JSON.parse(grezzo) as string[])
  } catch {
    // localStorage negato (navigazione privata) o contenuto illeggibile: la
    // collezione riparte vuota invece di far fallire il render della pagina.
    // Perdere le spunte è recuperabile, una griglia che non compare no.
  }
}

function iscrivi(avvisa: () => void) {
  ascoltatori.add(avvisa)
  return () => void ascoltatori.delete(avvisa)
}

export function commutaPossesso(id: string) {
  carica()
  const aggiornati = new Set(posseduti)
  if (!aggiornati.delete(id)) aggiornati.add(id)
  posseduti = aggiornati
  try {
    localStorage.setItem(CHIAVE, JSON.stringify([...aggiornati]))
  } catch {
    // Storage pieno o negato: lo stato in memoria resta valido per questa
    // sessione, semplicemente non sopravvive al ricaricamento.
  }
  for (const avvisa of ascoltatori) avvisa()
}

/**
 * Restituisce un booleano, non l'insieme: React salta il re-render dei
 * riquadri il cui valore non è cambiato, quindi una spunta su una carta non
 * ridisegna le altre duemila della griglia.
 *
 * Il server non ha localStorage: lì nessuna carta risulta posseduta e il
 * bagliore verde compare subito dopo l'idratazione.
 */
export function usePosseduta(id: string) {
  return useSyncExternalStore(
    iscrivi,
    () => {
      carica()
      return posseduti.has(id)
    },
    () => false,
  )
}

const VUOTA: ReadonlySet<string> = new Set()

/**
 * L'intero insieme delle stampe possedute, per chi deve contare o filtrare —
 * il conteggio «possedute N / M» e il filtro a tre stati. `usePosseduta`
 * resta per i riquadri: un booleano per riquadro evita di ridisegnare la
 * griglia a ogni spunta.
 *
 * Lo snapshot è il Set che `commutaPossesso` già sostituisce (mai muta): il
 * riferimento cambia solo quando cambia il contenuto, che è esattamente ciò
 * che `useSyncExternalStore` chiede. Sul server non c'è localStorage: lì
 * l'insieme è vuoto e i numeri veri compaiono all'idratazione, come già il
 * bagliore verde delle carte possedute.
 */
export function useCollezione(): ReadonlySet<string> {
  return useSyncExternalStore(
    iscrivi,
    () => {
      carica()
      return posseduti
    },
    () => VUOTA,
  )
}
