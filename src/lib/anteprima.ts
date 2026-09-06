type Rettangolo = { left: number; right: number; top: number; bottom: number }
type Dimensione = { larghezza: number; altezza: number }

/**
 * Dove mettere il pannello dell'anteprima rispetto alla carta che si sta
 * guardando. Funzione pura: le misure arrivano da chi chiama, così la regola
 * si prova senza un browser.
 *
 * Preferisce la destra, ripiega a sinistra quando a destra non ci sta, e in
 * ogni caso resta dentro la finestra — coprire la carta è meno peggio che
 * finire mezzo fuori schermo.
 */
export function posiziona(
  carta: Rettangolo,
  pannello: Dimensione,
  finestra: Dimensione,
  margine = 12,
): { sinistra: number; alto: number } {
  const aDestra = carta.right + margine
  const aSinistra = carta.left - margine - pannello.larghezza

  const sinistra =
    aDestra + pannello.larghezza <= finestra.larghezza
      ? aDestra
      : aSinistra >= 0
        ? aSinistra
        : Math.max(0, finestra.larghezza - pannello.larghezza)

  // Allineato al bordo alto della carta, poi rientrato nella finestra. Il
  // `max(0, …)` viene per ultimo: se il pannello è più alto della finestra
  // nessuna posizione lo contiene, e allora si sceglie di mostrarne la testa.
  const alto = Math.max(0, Math.min(carta.top, finestra.altezza - pannello.altezza))

  return { sinistra, alto }
}
