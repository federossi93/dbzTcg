import { expect, test } from 'vitest'
import { verifica } from '@/lib/traduzioni/verifica'

// Stringhe inventate: il testo delle carte è materiale protetto di Bandai e
// non va incollato nei test (vincolo di AGENTS.md). Queste esercitano le
// stesse regole del validatore.

test('una voce corretta non produce problemi', () => {
  expect(verifica('[On Play] Draw 2 cards.', '[On Play] Pesca 2 carte.')).toEqual([])
})

test('un numero perso o cambiato è un problema', () => {
  expect(verifica('Draw 2 cards.', 'Pesca carte.')).toContain('numeri diversi: 2 → nessuno')
  expect(verifica('Draw 2 cards.', 'Pesca 3 carte.')).toContain('numeri diversi: 2 → 3')
})

test('le etichette restano in inglese e nello stesso ordine', () => {
  // Nel valore memorizzato: la resa italiana avviene al render, non qui.
  expect(verifica('[On Play][Your Turn] Do it.', '[On Play] Fallo.')).toContain(
    'etichette diverse: [On Play], [Your Turn] → [On Play]',
  )
  expect(verifica('[On Play] Do it.', '[Quando Entra] Fallo.')).toContain(
    'etichette diverse: [On Play] → [Quando Entra]',
  )
})

/**
 * I numeri dentro i nomi propri fanno parte del nome, non delle regole:
 * riordinare <Android 17> — riordino che il validatore dichiara legittimo —
 * non deve far scattare il controllo sui numeri.
 */
test('i numeri dentro un nome proprio non contano come numeri di regola', () => {
  expect(verifica('KO <Android 17> and draw 2 cards.', 'Pesca 2 carte e metti KO <Android 17>.')).toEqual([])
})

/** Una riga incollata identica passava tutti gli altri controlli. */
test('una riga non tradotta affatto viene segnalata', () => {
  expect(verifica('Negate it.', 'Negate it.')).toContain('la traduzione è identica all originale')
})

test('i verbi di gioco lasciati in inglese vengono segnalati', () => {
  expect(verifica('Shuffle your deck.', 'Shuffle il tuo mazzo.')).toContain('residuo inglese: Shuffle')
  expect(verifica('Reveal it.', 'Reveal la carta.')).toContain('residuo inglese: Reveal')
})

test('i nomi propri si copiano, non si traducono', () => {
  expect(verifica('Play <Son Goku>.', 'Gioca <Figlio Goku>.')).toContain(
    'nomi propri diversi: <Son Goku> → <Figlio Goku>',
  )
  // Riordinarli è lecito: l'italiano mette il qualificatore dopo il nome.
  expect(verifica('A 《Saiyan》 <Son Goku>.', 'Un <Son Goku> 《Saiyan》.')).toEqual([])
  expect(verifica('Cards with 《Saiyan》.', 'Carte con 《Saiyano》.')).toContain(
    'nomi propri diversi: 《Saiyan》 → 《Saiyano》',
  )
})

test('le parentesi del promemoria restano nello stesso numero', () => {
  expect(verifica('[Blocker] (A note.)', '[Blocker] Una nota.')).toContain('parentesi diverse: 1 → 0')
})

test('un termine di glossario va reso con il termine deciso', () => {
  expect(verifica('Switch to Rest Mode.', 'Portala in Modalità Riposante.')).toContain(
    'glossario: "Rest Mode" richiede "Modalità Riposo"',
  )
})

test('un residuo inglese segnala una traduzione lasciata a metà', () => {
  expect(verifica('Draw 2 cards from your deck.', 'Pesca 2 cards dal tuo mazzo.')).toContain(
    'residuo inglese: cards',
  )
})

/**
 * I falsi allarmi sono il modo in cui un validatore smette di essere letto.
 * Questi tre casi sono italiano corretto e devono passare puliti: `per` e `in`
 * sono anche parole inglesi, e un nome proprio è inglese per definizione.
 */
test('l italiano corretto non viene scambiato per residuo inglese', () => {
  expect(verifica('Once per turn, do it.', 'Una volta per turno, fallo.')).toEqual([])
  expect(verifica('Put it in play.', 'Mettila in gioco.')).toEqual([])
  expect(verifica('Play <Master Roshi>.', 'Gioca <Master Roshi>.')).toEqual([])
})
