import { poolPerLeader } from '@/lib/queries/mazzo'

/**
 * Il pool delle carte che un Leader consente.
 *
 * Serve un endpoint e non un caricamento nella pagina perché il mazzo — e
 * quindi il Leader scelto — vive nel `localStorage` del browser: il server non
 * sa quale Leader sia stato scelto finché il client non glielo dice.
 *
 * L'alternativa era mandare in pagina l'intero pool (283 kB) e filtrarlo di là,
 * ma significherebbe spedire anche le carte che le regole rendono illegali.
 */
export async function GET(richiesta: Request) {
  const colore = new URL(richiesta.url).searchParams.get('colore')
  return Response.json(await poolPerLeader(colore))
}
