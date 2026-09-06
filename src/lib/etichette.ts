/**
 * `_p1` -> "ALT ART", `_p3` -> "ALT ART 3". La sigla grezza (P1) non diceva
 * nulla a chi guarda; il numero serve solo quando esistono più art alternative
 * della stessa carta, altrimenti è rumore.
 */
export function altArtLabel(variant: string) {
  const n = Number(variant.replace(/^_p/, ''))
  return n > 1 ? `ALT ART ${n}` : 'ALT ART'
}

// Il database usa gli identificatori del gioco in maiuscolo; qui stanno i nomi
// che si mostrano, in un posto solo — filtri e scheda dettaglio devono
// chiamare le stesse cose con le stesse parole.
export const TIPI_CARTA: Record<string, string> = {
  LEADER: 'Leader',
  BATTLE: 'Battle',
  EXTRA: 'Extra',
  ENERGY_MARKER: 'Energy Marker',
}

/** Le rarità nell'ordine del gioco, da comune a segreta, poi Leader e promo. */
export const RARITA = ['C', 'UC', 'R', 'SR', 'SCR', 'L', 'PR']
