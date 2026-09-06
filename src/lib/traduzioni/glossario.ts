/**
 * Vocabolario controllato. `en` riconosce il termine nella riga inglese, `it`
 * è ciò che la traduzione DEVE contenere quando `en` ha trovato qualcosa.
 *
 * Serve a una cosa sola: che lo stesso termine di gioco non venga reso in due
 * modi diversi su due carte diverse. È l'errore che rende un catalogo
 * inaffidabile senza che nessuna singola voce sembri sbagliata, e l'unico che
 * cresce con il numero di voci invece di restare costante.
 */
export const GLOSSARIO = [
  { nome: 'Battle Card', en: /\bBattle Cards?\b/, it: /\bCart[ae] Battaglia\b/ },
  { nome: 'Battle Area', en: /\bBattle Area\b/, it: /\bArea di Battaglia\b/ },
  { nome: 'Energy Area', en: /\bEnergy Area\b/, it: /\bArea Energia\b/ },
  // Il sito scrive sia "Energy Marker" sia "energy marker": è lo stesso
  // termine, e va reso allo stesso modo.
  { nome: 'energy marker', en: /\benergy markers?\b/i, it: /\bsegnalin[oi] energia\b/i },
  { nome: 'Leader Area', en: /\bLeader Area\b/, it: /\bArea Leader\b/ },
  { nome: 'Combo Area', en: /\bCombo Area\b/, it: /\bArea Combo\b/ },
  { nome: 'Charge Phase', en: /\bCharge Phase\b/, it: /\bFase di Carica\b/ },
  { nome: 'original cost', en: /\boriginal cost\b/, it: /\bcosto originale\b/ },
  { nome: 'random order', en: /\bin a random order\b/, it: /\bin ordine casuale\b/ },
  { nome: 'any order', en: /\bin any order\b/, it: /\bin un ordine qualsiasi\b/ },
  { nome: 'Rest Mode', en: /\bRest Mode\b/, it: /\bModalità Riposo\b/ },
  { nome: 'Active Mode', en: /\bActive Mode\b/, it: /\bModalità Attiva\b/ },
  { nome: 'the Drop', en: /\bthe Drop\b/, it: /\bScarto\b/ },
  { nome: 'special traits', en: /\bspecial traits\b/, it: /\btratti speciali\b/ },
  { nome: 'combo power', en: /\bcombo power\b/, it: /\bpotenza combo\b/ },
  { nome: 'deck', en: /\bdecks?\b/, it: /\bmazz[oi]\b/ },
  { nome: 'hand', en: /\byour hand\b/, it: /\btua mano\b/ },
  { nome: 'life', en: /\byour life\b/, it: /\btua vita\b/ },
  // "up to" seguito da una cifra è il quantificatore («fino a 1 carta»).
  // "add up to a total power of" è tutt'altro — significa «sommare a» — e
  // senza la cifra la regola scattava anche lì, contro una traduzione giusta.
  { nome: 'up to', en: /\bup to \d/, it: /\bfino a\b/ },
  { nome: 'or less', en: /\bor less\b/, it: /\bo meno\b/ },
]

/**
 * Parole che in una riga tradotta non hanno più ragione di esserci: se ne
 * resta anche una, la traduzione è stata lasciata a metà.
 *
 * Escluse di proposito: `Ki`, `combo`, `Leader`, `Extra`, che non hanno un
 * corrispondente italiano e restano come sono stampate. Escluse anche le
 * parole inglesi che sono parole italiane — `in`, `a`, `e`, `per`, `all` (che
 * comparirebbe dentro «all'avversario») — perché un falso allarme ripetuto
 * insegna a ignorare il validatore, ed è peggio di un controllo mancante.
 *
 * `card`, `Mode` e `Area` invece ci sono e ci devono stare: `\b` impedisce che
 * combacino dentro «Carta», «Modalità» e «Area di Battaglia», quindi il
 * termine italiano passa e l'inglese lasciato per sbaglio no.
 * `per` è stato tolto proprio così: il validatore lo ha segnalato dentro
 * «uno per turno», che è italiano corretto.
 *
 * Il validatore toglie `<…>`, `《…》` e `[…]` prima di cercarle: nomi di carta,
 * tratti ed etichette sono inglesi per definizione.
 */
export const RESIDUI_INGLESI =
  /\b(the|your|yours|this|that|these|those|from|with|when|whenever|while|card|cards|and|you|opponent|opponents|turn|turns|play|played|plays|life|hand|deck|decks|draw|draws|discard|choose|chooses|place|places|placed|placing|switch|switches|attack|attacks|attacking|block|blocks|blocking|cost|costs|less|instead|until|during|other|another|may|can|cannot|gets|get|is|are|was|were|be|been|power|Battle|Mode|Drop|Energy|Marker|Rest|Active|top|game|player|damage|traits|special|shuffle|shuffled|reveal|reveals|revealed|negate|negated|remove|removed|removing|reduce|reduced|look|looks|flip|flipped|skill|skills|attacked|returned|inflicts|equal|under|among|total|number|order|random|bottom|owner|owners)\b/i
