import type { Motivo, Problema } from '@/lib/mazzo'
import type { Testi } from './it'

/**
 * Le stringhe in inglese. Il tipo viene dall'italiano: una chiave che manca,
 * una funzione scambiata per una stringa o un parametro in più non compilano.
 *
 * I parametri non sono annotati di proposito — TypeScript li deduce dal tipo
 * contestuale — tranne dove il tipo dell'unione serve al `switch`.
 */
export const en: Testi = {
  locale: 'en-US',

  meta: {
    titolo: 'dbzTcg — Fusion World card catalogue',
    descrizione: 'A catalogue of the Dragon Ball Super Card Game Fusion World cards',
  },

  nav: {
    sezioni: 'Sections',
    espansioni: 'Sets',
    decks: 'Decks',
    lingua: 'Language',
  },

  catalogo: {
    occhiello: 'Card catalogue',
    conteggio: (carte, stampe) => `${carte} cards · ${stampe} printings`,
    espansione: 'Set',
    cerca: 'Search by name or number (e.g. FB01-001)',
    cercaAria: 'Search cards by name or number',
    risultati: (visibili, totale) => `${visibili} of ${totale}`,
    azzera: (attivi) => `Clear filters (${attivi})`,
    gruppoColore: 'Color',
    gruppoTipo: 'Type',
    gruppoCosto: 'Cost',
    gruppoRarita: 'Rarity',
    gruppoTratto: 'Trait',
    tuttiITratti: 'All traits',
    trattiScelti: (n) => `${n} traits`,
    cercaTesto: 'Search skill text',
    cercaTestoAria: 'Search the skill text of every card',
    possedute: (n, totale) => `owned ${n} / ${totale}`,
    gruppoCollezione: 'Collection',
    possessoTutte: 'All',
    possessoPossedute: 'Owned',
    possessoMancanti: 'Missing',
    tutte: 'All sets',
    cercaOvunque: 'Search across all sets',
    vuotoNonEnumerabile:
      'The official site does not allow listing the cards in this set, so the catalogue cannot include them.',
    vuotoEspansione: 'No cards in this set.',
    vuotoRicerca: (query) => `No card matches “${query}” with these filters.`,
    vuotoFiltri: 'No card matches these filters.',
  },

  carta: {
    segnaPosseduta: 'Mark as owned',
    nellaCollezione: 'In your collection',
    togliDallaCollezione: 'Remove from collection',
    segnaPossedutaAria: 'Mark as owned',
    dettagli: 'Details',
    dettagliDi: (cardNo) => `Details for ${cardNo}`,
    cardmarket: 'Find on Cardmarket',
    cardmarketDi: (cardNo) => `Find ${cardNo} on Cardmarket`,
    chiudi: 'Close',
    navigazione: 'Card navigation',
    precedente: 'Previous card',
    successiva: 'Next card',
    giraAria: (awakened) => (awakened ? 'Show the normal side' : 'Show the Awakened side'),
    giraTitolo: (awakened) => (awakened ? 'Flip: normal side' : 'Flip: Awakened side'),
    statistiche: 'Stats',
    tipo: 'Type',
    colore: 'Color',
    costo: 'Cost',
    potenza: 'Power',
    potenzaCombo: 'Combo power',
    tratti: 'Traits',
    abilita: 'Skills',
    ottenutaDa: 'Obtained from',
    filtraTratto: (nome) => `Show cards with the ${nome} trait`,
    carico: 'Loading the card…',
    nonDisponibile: 'The official site does not publish this card’s data.',
    nonTradotta: 'No Italian translation for this line',
  },

  decks: {
    occhiello: 'Your decks',
    titolo: 'Decks',
    nuovo: 'New deck',
    vuoto: 'You have no decks yet. Create one: it starts with choosing a Leader.',
    senzaLeader: 'no Leader',
    legale: 'Legal',
    elimina: (nome) => `Delete ${nome}`,
    confermaElimina: (nome) => `Delete “${nome}”? This cannot be undone.`,
  },

  costruttore: {
    perduto: 'This deck is gone, or it was created in another browser.',
    nomeMazzo: 'Deck name',
    tornaAiMazzi: 'Your decks',
    invito: 'Choose a Leader to begin. From then on you will only see the cards it can play.',
    leader: 'Leader',
    normale: 'Normal',
    awakened: 'Awakened',
    mazzo: 'Deck',
    cambia: 'Change',
    annulla: 'Cancel',
    attesaPool: 'Hold on: checking which cards would still be playable.',
    confermaCambio: (nome, perse) => `${nome} cannot play ${perse} cards already in the deck. Remove them?`,
    ancoraNessuna: 'No cards yet.',
    codiceMazzo: 'Deck code',
    copiaCodice: 'Copy',
    codiceCopiato: 'Copied',
    codiceNonDisponibile: 'Digital deck code unavailable: one or more cards are not in the client.',
    erroreCopiaCodice: 'Copy failed. You can select and copy the code manually.',
    togliCopia: (cardNo) => `Remove one copy of ${cardNo}`,
    mazzoLegale: (max) => `Legal deck · ${max} cards maximum`,
    carico: 'Loading the cards your Leader can play…',
    errorePool: 'I could not load your Leader’s cards. Reload the page to try again.',
    cercaPool: 'Search by name or number',
    cercaPoolAria: 'Search the card pool',
    giocabili: (n) => `${n} playable cards`,
    filtroCosto: 'Cost',
    filtroTipo: 'Type',
    azzeraFiltri: 'Clear',
    curva: 'Curve',
    battleCarte: (n) => `${n} Battle`,
    extraCarte: (n) => `${n} Extra`,
    costoMedio: (m) => `average cost ${m}`,
    comboCarte: (n, potenza) => `${n} combos at ${potenza}`,
    copieMancanti: (n, cardNo) => `${n} copies of ${cardNo} short of the maximum`,
    alMassimo: ' · at maximum',
    aggiungi: (nome) => `Add ${nome}`,
  },

  regole: {
    motivo: (m: Motivo) => {
      switch (m.regola) {
        case 'mazzoPieno':
          return `the deck already has ${m.max} cards, the maximum allowed`
        case 'colore':
          return `your Leader is not ${m.colore ?? 'this color'}`
        case 'dragonBall':
          return `already ${m.max} [Dragon Ball] cards, the maximum allowed`
        case 'copie':
          return `already ${m.max} copies of ${m.cardNo}, the maximum allowed`
      }
    },
    problema: (p: Problema) => {
      switch (p.regola) {
        case 'serveLeader':
          return 'a Leader is required'
        case 'minime':
          return `at least ${p.min} cards are required, you have ${p.n}`
        case 'massime':
          return `at most ${p.max} cards, you have ${p.n}`
      }
    },
  },
}
