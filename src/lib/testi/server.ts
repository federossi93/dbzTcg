import { cookies } from 'next/headers'
import { COOKIE_LINGUA, type Lingua } from './cookie'
import { en } from './en'
import { it, type Testi } from './it'

/**
 * `cookies()` rende dinamica la rotta che la chiama. Verificato con
 * `next build`: /decks/[id] e /espansioni/[code] erano già dinamiche, quindi
 * il costo aggiunto riguarda solo / e /decks, che non interrogano il database.
 */
export async function linguaDaCookie(): Promise<Lingua> {
  return (await cookies()).get(COOKIE_LINGUA)?.value === 'en' ? 'en' : 'it'
}

export async function testiServer(): Promise<Testi> {
  return (await linguaDaCookie()) === 'en' ? en : it
}
