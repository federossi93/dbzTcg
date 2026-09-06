'use client'

import { useSyncExternalStore } from 'react'
import type { Mazzo } from '@/lib/mazzo'

const CHIAVE = 'dbztcg:mazzi'

/**
 * I mazzi salvati. Stesso schema di `collezione.ts` e `lingua.ts`: negozio di
 * modulo con `useSyncExternalStore`, niente context da montare.
 *
 * La forma è piatta e senza riferimenti agli oggetti carta apposta: passare a
 * due tabelle `Deck`/`DeckCard` sarà una trasposizione, non una riscrittura
 * del costruttore.
 *
 * ponytail: niente sincronizzazione fra dispositivi né condivisione finché non
 * ci sono account e tabelle. La forma dei dati è già pronta, il resto no.
 */
let mazzi: Mazzo[] = []
let caricati = false
const ascoltatori = new Set<() => void>()

function carica() {
  if (caricati) return
  caricati = true
  try {
    const grezzo = localStorage.getItem(CHIAVE)
    const letti: unknown = grezzo ? JSON.parse(grezzo) : null
    // `JSON.parse` non lancia su un JSON valido della forma sbagliata: senza
    // questo controllo un `{"a":1}` finito nella chiave romperebbe la pagina a
    // ogni caricamento, per sempre.
    if (Array.isArray(letti)) mazzi = letti as Mazzo[]
  } catch {
    // localStorage negato o contenuto illeggibile: si riparte da zero invece
    // di far fallire il render. Perdere i mazzi è recuperabile, una pagina che
    // non compare no.
  }
}

function scrivi(nuovi: Mazzo[]) {
  // Riferimento nuovo a ogni scrittura e stabile fra una e l'altra: se la
  // lettura restituisse un array diverso a ogni chiamata, React rientrerebbe
  // in render all'infinito.
  mazzi = nuovi
  try {
    localStorage.setItem(CHIAVE, JSON.stringify(nuovi))
  } catch {
    // Storage pieno o negato: la modifica vale per questa sessione e basta.
  }
  for (const avvisa of ascoltatori) avvisa()
}

/** Sincrona e senza hook: è la porta d'ingresso dei test. */
export function leggiMazzi(): Mazzo[] {
  carica()
  return mazzi
}

export function creaMazzo(nome: string): Mazzo {
  const ora = new Date().toISOString()
  const m: Mazzo = { id: crypto.randomUUID(), nome, leader: '', carte: {}, creato: ora, aggiornato: ora }
  scrivi([...leggiMazzi(), m])
  return m
}

export function salvaMazzo(m: Mazzo): Mazzo {
  const aggiornato = { ...m, aggiornato: new Date().toISOString() }
  scrivi(leggiMazzi().map((x) => (x.id === m.id ? aggiornato : x)))
  return aggiornato
}

export function eliminaMazzo(id: string) {
  scrivi(leggiMazzi().filter((x) => x.id !== id))
}

const VUOTI: Mazzo[] = []

function iscrivi(avvisa: () => void) {
  ascoltatori.add(avvisa)
  return () => void ascoltatori.delete(avvisa)
}

/** Il server non ha localStorage: lì l'elenco è vuoto, e si popola dopo l'idratazione. */
export function useMazzi(): Mazzo[] {
  return useSyncExternalStore(iscrivi, leggiMazzi, () => VUOTI)
}

export function useMazzo(id: string): Mazzo | undefined {
  return useMazzi().find((m) => m.id === id)
}
