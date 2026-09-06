/**
 * Il nome del cookie e il tipo della lingua stanno qui, in un modulo senza
 * direttive, perché li leggono sia il server sia il client.
 *
 * Non possono stare in `lingua.tsx`: quello è `'use client'`, e sul server
 * OGNI export di un modulo client diventa un riferimento al modulo, non il
 * valore. Il server avrebbe cercato un cookie di nome «[object Object]» e
 * sarebbe rimasto in italiano per sempre, in silenzio.
 *
 * Senza `:` nel nome: non è un token valido per un cookie-name (RFC 6265).
 */
export const COOKIE_LINGUA = 'dbztcg_lingua'

export type Lingua = 'it' | 'en'
