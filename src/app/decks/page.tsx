import ElencoMazzi from '@/components/ElencoMazzi'
import { listaLeader } from '@/lib/queries/mazzo'

export default async function Decks() {
  const leader = (await listaLeader()).map(({ cardNo, nome, immagine }) => ({ cardNo, nome, immagine }))
  return <ElencoMazzi leader={leader} />
}
