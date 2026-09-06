import type { Motivo, Problema } from '@/lib/mazzo'

/**
 * Le stringhe dell'interfaccia in italiano. Questo file è la fonte di verità:
 * il suo tipo è il contratto che `en.ts` deve rispettare, quindi una chiave
 * aggiunta qui e dimenticata là non compila. È l'unica cosa che tiene in piedi
 * due lingue nel tempo — la disciplina no.
 *
 * Niente `as const`: restringerebbe ogni stringa al proprio letterale e
 * l'inglese dovrebbe ripetere le frasi italiane alla lettera.
 *
 * L'interpolazione si fa con funzioni e non con segnaposto dentro le stringhe:
 * sono già tipate, non serve un motore di sostituzione, e l'ordine delle parti
 * può cambiare da una lingua all'altra.
 */
export const it = {
  locale: 'it-IT',

  meta: {
    titolo: 'dbzTcg — Catalogo carte Fusion World',
    descrizione: 'Catalogo delle carte del Dragon Ball Super Card Game Fusion World',
  },

  nav: {
    sezioni: 'Sezioni',
    espansioni: 'Espansioni',
    decks: 'Decks',
    lingua: 'Lingua',
  },

  catalogo: {
    occhiello: 'Catalogo carte',
    conteggio: (carte: number, stampe: number) => `${carte} carte · ${stampe} stampe`,
    espansione: 'Espansione',
    cerca: 'Cerca per nome o seriale (es. FB01-001)',
    cercaAria: 'Cerca carte per nome o seriale',
    risultati: (visibili: number, totale: number) => `${visibili} su ${totale}`,
    azzera: (attivi: number) => `Azzera filtri (${attivi})`,
    gruppoColore: 'Colore',
    gruppoTipo: 'Tipo',
    gruppoCosto: 'Costo',
    gruppoRarita: 'Rarità',
    gruppoTratto: 'Tratto',
    tuttiITratti: 'Tutti i tratti',
    trattiScelti: (n: number) => `${n} tratti`,
    cercaTesto: 'Cerca nel testo delle abilità',
    cercaTestoAria: 'Cerca nel testo delle abilità di tutte le carte',
    possedute: (n: number, totale: number) => `possedute ${n} / ${totale}`,
    gruppoCollezione: 'Collezione',
    possessoTutte: 'Tutte',
    possessoPossedute: 'Possedute',
    possessoMancanti: 'Mancanti',
    tutte: 'Tutte le espansioni',
    cercaOvunque: 'Cerca in tutte le espansioni',
    vuotoNonEnumerabile:
      'Il sito ufficiale non permette di elencare le carte di questa espansione: il catalogo non può includerle.',
    vuotoEspansione: 'Nessuna carta in questa espansione.',
    vuotoRicerca: (query: string) => `Nessuna carta corrisponde a «${query}» con questi filtri.`,
    vuotoFiltri: 'Nessuna carta corrisponde a questi filtri.',
  },

  // Le due funzioni con un ternario dichiarano `: string` di proposito: senza,
  // TypeScript ne dedurrebbe l'unione dei letterali italiani e `en.ts` dovrebbe
  // restituire quelle frasi alla lettera. Stessa ragione del divieto di
  // `as const` su questo oggetto.
  carta: {
    segnaPosseduta: 'Segna come posseduta',
    nellaCollezione: 'Nella collezione',
    togliDallaCollezione: 'Togliere dalla collezione',
    segnaPossedutaAria: 'Segnare come posseduta',
    dettagli: 'Dettagli',
    dettagliDi: (cardNo: string) => `Dettagli di ${cardNo}`,
    cardmarket: 'Cerca su Cardmarket',
    cardmarketDi: (cardNo: string) => `Cerca ${cardNo} su Cardmarket`,
    chiudi: 'Chiudi',
    navigazione: 'Navigazione carte',
    precedente: 'Carta precedente',
    successiva: 'Carta successiva',
    giraAria: (awakened: boolean): string => (awakened ? 'Mostra il lato normale' : 'Mostra il lato Awakened'),
    giraTitolo: (awakened: boolean): string => (awakened ? 'Gira: lato normale' : 'Gira: lato Awakened'),
    statistiche: 'Statistiche',
    tipo: 'Tipo',
    colore: 'Colore',
    costo: 'Costo',
    potenza: 'Potenza',
    potenzaCombo: 'Potenza combo',
    tratti: 'Tratti',
    abilita: 'Abilità',
    ottenutaDa: 'Si ottiene da',
    filtraTratto: (nome: string) => `Mostra le carte con il tratto ${nome}`,
    carico: 'Carico la scheda…',
    nonDisponibile: 'Il sito ufficiale non pubblica la scheda di questa carta.',
    nonTradotta: 'Nessuna traduzione italiana per questa riga',
  },

  decks: {
    occhiello: 'I tuoi mazzi',
    titolo: 'Decks',
    nuovo: 'Nuovo mazzo',
    vuoto: 'Non hai ancora nessun mazzo. Creane uno: si comincia scegliendo un Leader.',
    senzaLeader: 'nessun Leader',
    legale: 'Legale',
    elimina: (nome: string) => `Elimina ${nome}`,
    confermaElimina: (nome: string) => `Elimino «${nome}»? Non si torna indietro.`,
  },

  costruttore: {
    perduto: 'Questo mazzo non esiste più, oppure è stato creato in un altro browser.',
    nomeMazzo: 'Nome del mazzo',
    tornaAiMazzi: 'I tuoi decks',
    invito: 'Scegli un Leader per cominciare. Da quel momento vedrai qui solo le carte che può giocare.',
    leader: 'Leader',
    normale: 'Normale',
    awakened: 'Awakened',
    mazzo: 'Mazzo',
    cambia: 'Cambia',
    annulla: 'Annulla',
    attesaPool: 'Aspetta: sto controllando quali carte resterebbero giocabili.',
    confermaCambio: (nome: string, perse: number) =>
      `${nome} non può giocare ${perse} carte già nel mazzo. Le tolgo?`,
    ancoraNessuna: 'Ancora nessuna carta.',
    codiceMazzo: 'Codice mazzo',
    copiaCodice: 'Copia',
    codiceCopiato: 'Copiato',
    codiceNonDisponibile: 'Codice digitale non disponibile: una o più carte non sono presenti nel client.',
    erroreCopiaCodice: 'Copia non riuscita. Puoi selezionare e copiare il codice manualmente.',
    togliCopia: (cardNo: string) => `Togli una copia di ${cardNo}`,
    mazzoLegale: (max: number) => `Mazzo legale · massimo ${max} carte`,
    carico: 'Carico le carte che il tuo Leader può giocare…',
    errorePool: 'Non sono riuscito a caricare le carte del tuo Leader. Ricarica la pagina per riprovare.',
    cercaPool: 'Cerca per nome o seriale',
    cercaPoolAria: 'Cerca nel pool',
    giocabili: (n: number) => `${n} carte giocabili`,
    filtroCosto: 'Costo',
    filtroTipo: 'Tipo',
    azzeraFiltri: 'Azzera',
    curva: 'Curva',
    battleCarte: (n: number) => `${n} Battle`,
    extraCarte: (n: number) => `${n} Extra`,
    costoMedio: (m: string) => `costo medio ${m}`,
    comboCarte: (n: number, potenza: string) => `${n} combo da ${potenza}`,
    copieMancanti: (n: number, cardNo: string) => `mancano ${n} copie di ${cardNo} al massimo`,
    alMassimo: ' · al massimo',
    aggiungi: (nome: string) => `Aggiungi ${nome}`,
  },

  /**
   * L'unico posto in cui un motivo di rifiuto diventa una frase. I punti che
   * ne hanno bisogno sono tre — il pulsante del pool, l'elenco delle mancanze,
   * la riga di stato in /decks — e devono chiamare queste, non riscriverne
   * ciascuno una copia destinata a divergere.
   */
  regole: {
    motivo: (m: Motivo) => {
      switch (m.regola) {
        case 'mazzoPieno':
          return `il mazzo ha già ${m.max} carte, il massimo consentito`
        case 'colore':
          return `il tuo Leader non è ${m.colore ?? 'di questo colore'}`
        case 'dragonBall':
          return `già ${m.max} carte [Dragon Ball], il massimo consentito`
        case 'copie':
          return `già ${m.max} copie di ${m.cardNo}, il massimo consentito`
      }
    },
    problema: (p: Problema) => {
      switch (p.regola) {
        case 'serveLeader':
          return 'serve un Leader'
        case 'minime':
          return `servono almeno ${p.min} carte, ne hai ${p.n}`
        case 'massime':
          return `al massimo ${p.max} carte, ne hai ${p.n}`
      }
    },
  },
}

export type Testi = typeof it
