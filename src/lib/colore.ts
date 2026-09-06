/**
 * Il colore effettivo di una faccia.
 *
 * Sette carte promo (FP-009, FP-010, FP-011, FP-013, FP-014, FP-015, FP-026)
 * hanno `color = null` perché il sito le pubblica con
 * `<div class="colValue" data-color="no-color">-</div>`: il parser è fedele, la
 * lacuna è a monte. Il colore è però scritto nel costo specificato, e la
 * corrispondenza è univoca — verificata su 2.131 osservazioni del catalogo,
 * nessun simbolo mappa su due colori.
 *
 * Vive qui e non nel costruttore di mazzi perché il difetto è generale: senza
 * questa funzione il filtro colore del catalogo salta quelle sette carte in
 * silenzio.
 */
const COLORE_DEL_SIMBOLO: Record<string, string> = {
  B: 'Black',
  G: 'Green',
  R: 'Red',
  U: 'Blue',
  Y: 'Yellow',
}

export function coloreDiFaccia(faccia: { color: string | null; specifiedCost: string[] }): string | null {
  if (faccia.color) return faccia.color

  const colori = new Set(faccia.specifiedCost.map((s) => COLORE_DEL_SIMBOLO[s]).filter(Boolean))
  // Un costo che mescola due colori non identifica la carta: dichiarare `null`
  // è più onesto che scegliere il primo simbolo.
  return colori.size === 1 ? [...colori][0]! : null
}
