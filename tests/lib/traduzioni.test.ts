import { expect, test } from 'vitest'
import { famigliaEtichetta, originale, traduciEtichetteRiga } from '@/lib/traduzioni'
import { traduciRiga } from '@/lib/traduzioni/frasi'

// Le stringhe qui sotto sono inventate: esercitano le stesse regole senza
// incollare il testo delle carte, che è materiale protetto di Bandai (vincolo
// di AGENTS.md). Le uniche eccezioni sono le frasi di regolamento che il
// traduttore deve riconoscere alla lettera — lì il testo È la regola sotto
// test, e accorciarlo la renderebbe non verificata.

test('le etichette si traducono, comprese quelle composte', () => {
  expect(traduciEtichetteRiga('[When Attacking] Fare a thing.')).toBe('[Quando Attacca] Fare a thing.')
  expect(traduciEtichetteRiga("[On Play/When KO'd] Fare a thing.")).toBe(
    '[Quando Entra/Quando è KO] Fare a thing.',
  )
})

test("l'entità HTML rimasta nell'ingestion non arriva a schermo", () => {
  // Un paio di carte hanno `＆#039;` salvato al posto dell'apostrofo.
  expect(traduciEtichetteRiga('[Opponent＆#039;s Turn]')).toBe('[Turno Avversario]')
  expect(originale('[Opponent＆#039;s Turn]')).toBe("[Opponent's Turn]")
})

test("una riga presente nell archivio ne restituisce la traduzione", () => {
  // Il valore memorizzato conserva le etichette in inglese: la loro resa è un
  // passo separato, così cambiarla non tocca le voci d'archivio.
  expect(traduciRiga('[When Attacking] Draw 1 card.')).toBe('[When Attacking] Pesca 1 carta.')
})

/**
 * Una riga assente non va inventata: `null` è la risposta corretta, e chi la
 * mostra la dichiara con il marcatore EN. Il difetto che ha fatto abbandonare
 * le regole a frammento era proprio questo — righe mezze italiane e mezze
 * inglesi, peggiori dell'originale.
 */
test('una riga assente dall archivio non viene inventata', () => {
  expect(traduciRiga('[Permanent] Something long and unique that no card prints.')).toBeNull()
})

test('il colore della piastrina segue la famiglia dell abilità', () => {
  expect(famigliaEtichetta('On Play')).toBe('auto')
  expect(famigliaEtichetta('Activate Main')).toBe('attiva')
  expect(famigliaEtichetta('Permanent')).toBe('permanente')
  expect(famigliaEtichetta('Once per turn')).toBe('condizione')
  expect(famigliaEtichetta('Critical')).toBe('chiave')
  // Una combinazione prende la famiglia del primo elemento, che è quello che
  // il gioco stampa per primo.
  expect(famigliaEtichetta("On Play/When KO'd")).toBe('auto')
})

/**
 * Il colore viene deciso sul testo mostrato, che in italiano è tradotto:
 * "Turno Avversario" deve restare rosso come "Opponent's Turn", altrimenti
 * commutare lingua cambia il significato della piastrina.
 */
/**
 * Il sito scrive la stessa etichetta con maiuscole diverse a seconda del set
 * (`[Once per turn]` nei primi, `[Once Per Turn]` da FB11): sono la stessa
 * cosa, e trattarle come due lasciava 81 righe non tradotte e colorate male.
 */
test('la stessa etichetta con maiuscole diverse è la stessa etichetta', () => {
  expect(traduciEtichetteRiga('[Once Per Turn] x')).toBe('[Una volta per turno] x')
  expect(traduciEtichetteRiga('[Once per turn] x')).toBe('[Una volta per turno] x')
  expect(famigliaEtichetta('Once Per Turn')).toBe('condizione')
})

test('la famiglia si riconosce anche sul nome tradotto', () => {
  expect(famigliaEtichetta('Turno Avversario')).toBe('condizione')
  expect(famigliaEtichetta('Quando Attacca')).toBe('auto')
  expect(famigliaEtichetta('Permanente')).toBe('permanente')
  expect(famigliaEtichetta('Attiva: Principale')).toBe('attiva')
})
