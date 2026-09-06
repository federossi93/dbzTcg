import type { Mazzo } from '@/lib/mazzo'

type CartaDigitale = {
  cardNo: string
  nome: string
  digitalCode: string | null
}

export function esportaMazzo(
  mazzo: Pick<Mazzo, 'nome' | 'leader' | 'carte'>,
  leader: CartaDigitale,
  carte: ReadonlyMap<string, CartaDigitale>,
): string | null {
  if (!mazzo.leader || !leader.digitalCode) return null

  const righe = [`Name (${mazzo.nome})`, `1 ${leader.cardNo} ${leader.nome} (${leader.digitalCode})`]
  for (const [cardNo, copie] of Object.entries(mazzo.carte).sort(([a], [b]) => a.localeCompare(b))) {
    if (copie <= 0) continue
    const carta = carte.get(cardNo)
    if (!carta?.digitalCode) return null
    righe.push(`${copie} ${cardNo} ${carta.nome} (${carta.digitalCode})`)
  }
  return righe.join('\n')
}
