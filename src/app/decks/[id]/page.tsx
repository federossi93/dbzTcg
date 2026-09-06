import Costruttore from '@/components/Costruttore'
import { listaLeader } from '@/lib/queries/mazzo'

/**
 * Carica SOLO i 79 Leader (13 kB). Il pool delle carte non si carica qui: fino
 * a quando un Leader non è scelto non si sa quali colori siano ammessi, e
 * caricarli tutti significherebbe mandare in pagina anche ciò che le regole
 * rendono illegale.
 */
export default async function PaginaMazzo() {
  return <Costruttore leader={await listaLeader()} />
}
