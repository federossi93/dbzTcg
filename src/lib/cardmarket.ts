/**
 * Link alla ricerca di una carta su Cardmarket, per SERIALE.
 *
 * Il seriale (`FB01-001`) individua una carta sola; il nome no — «Son Goku» sta
 * su decine di carte diverse e la ricerca per nome restituiva un elenco da
 * spulciare.
 *
 * Lo slug del gioco è `DragonBallSuper`: le pagine delle espansioni Fusion
 * World stanno sotto quello. Il percorso `Products/Search?searchString=` NON è
 * verificato automaticamente, perché Cardmarket risponde 403 a qualunque
 * richiesta non umana. Se un giorno cambia, si corregge qui e basta.
 */
const BASE = 'https://www.cardmarket.com/en/DragonBallSuper/Products/Search'

export const urlCardmarket = (cardNo: string) => `${BASE}?searchString=${encodeURIComponent(cardNo)}`
