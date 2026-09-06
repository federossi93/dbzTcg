/**
 * Il sito ufficiale pubblica Fusion World solo in inglese e giapponese:
 * /fw/it/, /fw/fr/, /fw/de/ e /fw/es/ rispondono 404. Non esiste quindi un
 * testo italiano da importare, e le traduzioni qui sotto sono nostre.
 *
 * La regola che ne consegue: si traduce solo ciò che è un vocabolario chiuso
 * o una frase fissa ripetuta identica su centinaia di carte. Il resto resta in
 * inglese, perché su un testo di regole una parola sbagliata cambia cosa fa la
 * carta, e una traduzione inventata è peggio di nessuna traduzione. Il
 * commutatore IT/EN nella scheda tiene sempre l'originale a un clic.
 *
 * ponytail: copertura per frasi ricorrenti, non per ogni carta. Serve una vera
 * tabella di traduzioni (una colonna in più su CardFace, popolata a mano o da
 * una fonte italiana) il giorno in cui deve essere completa.
 */

// L'ingestion salva `＆#039;` (entità HTML doppiamente codificata) invece
// dell'apostrofo su un paio di carte. Si normalizza qui, dove passano tutti i
// lettori, invece che in ogni punto che confronta un'etichetta.
export const ripulisci = (testo: string) =>
  testo
    .replaceAll('＆', '&')
    .replaceAll('&#039;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')

/**
 * Vocabolario chiuso: le 25 voci con cui il gioco compone tutte le etichette
 * (le combinazioni tipo `[On Play/When KO'd]` si traducono pezzo per pezzo).
 */
const ETICHETTE: Record<string, string> = {
  'On Play': 'Quando Entra',
  'Activate Main': 'Attiva: Principale',
  'Activate Battle': 'Attiva: Battaglia',
  Battle: 'Battaglia',
  Ki: 'Ki',
  'When Attacking': 'Quando Attacca',
  'When Blocking': 'Quando Blocca',
  "When KO'd": 'Quando è KO',
  Permanent: 'Permanente',
  'Once per turn': 'Una volta per turno',
  'Super Combo': 'Super Combo',
  Auto: 'Auto',
  Blocker: 'Bloccante',
  'Your Turn': 'Tuo Turno',
  "Opponent's Turn": 'Turno Avversario',
  'End of Your Turn': 'Fine del Tuo Turno',
  Evolve: 'Evoluzione',
  'Fusion Evolve': 'Evoluzione Fusione',
  Awaken: 'Risveglio',
  Critical: 'Critico',
  Field: 'Campo',
  'Double Strike': 'Doppio Colpo',
  'Triple Strike': 'Triplo Colpo',
  Barrier: 'Barriera',
  'Dragon Ball': 'Dragon Ball',
}

/**
 * Il colore dell'etichetta non è decorativo: sulle carte stampate raggruppa le
 * abilità per famiglia, ed è così che un giocatore le riconosce prima ancora
 * di leggerle. I valori vengono campionati dalle illustrazioni.
 */
const FAMIGLIE: Record<string, string[]> = {
  // Si innesca da sola, a un momento preciso.
  auto: ['Auto', 'On Play', 'When Attacking', 'When Blocking', "When KO'd"],
  // La attivi tu.
  attiva: ['Activate Main', 'Activate Battle', 'Battle', 'Awaken', 'Evolve', 'Fusion Evolve'],
  // Sempre in vigore.
  permanente: ['Permanent'],
  // Limita quando o quante volte.
  condizione: ['Once per turn', 'Your Turn', "Opponent's Turn", 'End of Your Turn'],
}

// La mappa indicizza sia il nome inglese sia la sua traduzione: la piastrina
// viene colorata a partire dal testo che si sta mostrando, e commutare su IT
// non deve far cambiare colore a un'abilità.
/**
 * Il sito scrive la stessa etichetta con maiuscole diverse a seconda del set:
 * `[Once per turn]` nei primi, `[Once Per Turn]` da FB11. Sono la stessa cosa,
 * e cercarle a maiuscole significative lasciava 81 righe non tradotte e con la
 * piastrina del colore sbagliato. Le chiavi si normalizzano, i valori no.
 */
const chiave = (nome: string) => nome.toLowerCase()

const FAMIGLIA_PER_ETICHETTA = new Map(
  Object.entries(FAMIGLIE).flatMap(([famiglia, etichette]) =>
    etichette.flatMap((e) =>
      [e, ETICHETTE[e]].filter(Boolean).map((nome) => [chiave(nome as string), famiglia] as const),
    ),
  ),
)

// Indice per la ricerca, non per la resa: il valore mostrato resta quello
// scritto in `ETICHETTE`.
const ETICHETTA_PER_CHIAVE = new Map(Object.entries(ETICHETTE).map(([en, it]) => [chiave(en), it]))

/** Le parole chiave del gioco (Critico, Bloccante, Campo…) sono il caso base. */
export function famigliaEtichetta(etichetta: string) {
  const prima = ripulisci(etichetta).split('/')[0]!.trim()
  return FAMIGLIA_PER_ETICHETTA.get(chiave(prima)) ?? 'chiave'
}

// `[On Play/When KO'd]` si traduce pezzo per pezzo: le combinazioni sono
// tredici e cambiano a ogni set, gli elementi che le compongono no.
function traduciEtichetta(contenuto: string) {
  return ripulisci(contenuto)
    .split('/')
    .map((parte) => ETICHETTA_PER_CHIAVE.get(chiave(parte.trim())) ?? parte.trim())
    .join('/')
}

/** Solo pulizia delle entità, per chi vuole leggere l'originale. */
export const originale = ripulisci

/**
 * Traduce le etichette di una riga lasciando intatto il resto. Vive separata
 * dall'archivio delle frasi perché le due cose cambiano a ritmi diversi: le
 * etichette sono 33 e stabili, le frasi 1.865 e in lavorazione.
 */
export const traduciEtichetteRiga = (testo: string) =>
  ripulisci(testo).replace(/\[([^\]]+)\]/g, (_, contenuto: string) => `[${traduciEtichetta(contenuto)}]`)
