import { cercaTesto } from '@/lib/queries/ricerca'

/**
 * La ricerca nel testo delle abilità. Sta sul server perché l'indice nelle
 * due lingue pesa più dell'intera griglia magra (misurato: 1.059 kB contro
 * 702): viaggiano i seriali trovati, non i testi.
 */
export async function GET(richiesta: Request) {
  const q = new URL(richiesta.url).searchParams.get('q') ?? ''
  return Response.json({ carte: await cercaTesto(q) })
}
