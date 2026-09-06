import * as cheerio from 'cheerio'
import type { CheerioAPI } from 'cheerio'
import { ripulisci } from '../../../src/lib/traduzioni'
import { BASE_URL } from '../http'
import type { CardSide } from './list'

export type CardTypeName = 'LEADER' | 'BATTLE' | 'EXTRA' | 'ENERGY_MARKER'

export type ParsedFace = {
  side: CardSide
  name: string
  color: string | null
  cost: number | null
  specifiedCost: string[]
  power: number | null
  comboPower: number | null
  skills: string[]
  traits: string[]
}

export type ParsedDetail = {
  cardNo: string
  rarity: string | null
  cardType: CardTypeName
  obtainedFrom: string | null
  faces: ParsedFace[]
  images: { side: CardSide; sourceUrl: string }[]
}

const EMPTY = '-'

function clean(value: string): string | null {
  const t = value.replace(/\s+/g, ' ').trim()
  return t === '' || t === EMPTY ? null : t
}

export function toNumber(value: string): number | null {
  const t = clean(value)
  if (t === null) return null
  // Togliamo SOLO i separatori delle migliaia. Una sostituzione cieca di
  // «tutto ciò che non è cifra» fonderebbe un ipotetico "10 (nota 5)" in 105:
  // un numero sintatticamente valido e silenziosamente sbagliato, che nessun
  // controllo a valle potrebbe più distinguere da un dato vero.
  const compact = t.replace(/[\s, ]/g, '')
  if (!/^-?\d+$/.test(compact)) return null
  return Number(compact)
}

/** Ritorna la cella `.cardDataCell` la cui <h6> corrisponde all'etichetta. */
/**
 * Match per PREFISSO, non per uguaglianza: quando Bandai pubblica un'errata
 * rietichetta la cella in «Skills (Errata Applied)». Con l'uguaglianza esatta
 * la cella diventava introvabile e la carta falliva del tutto — quattro carte
 * erano ferme con le abilita vuote proprio per questo.
 *
 * Il prefisso resta abbastanza stretto da far scattare comunque il controllo
 * anti-markup-cambiato: se l'etichetta sparisse o cambiasse parola iniziale,
 * la cella non si trova e la carta fallisce rumorosamente, che e il
 * comportamento voluto.
 */
function cell($: CheerioAPI, label: string) {
  const atteso = label.toLowerCase()
  return $('.cardDataCell')
    .filter((_, el) => $(el).find('h6').first().text().trim().toLowerCase().startsWith(atteso))
    .first()
}

/** Valore di una cella per un lato: usa .is-front/.is-back se presenti, altrimenti il valore condiviso. */
function cellValue($: CheerioAPI, label: string, side: CardSide): string {
  const c = cell($, label)
  if (c.length === 0) return ''

  const sided = c.find(side === 'FRONT' ? '.data.is-front' : '.data.is-back')
  if (sided.length > 0) return sided.first().text()

  return c.find('.data').first().text()
}

/**
 * Due carte hanno il testo rotto nei BYTE serviti dal sito, non nel nostro
 * parser: FP-058 ha un frammento di markup incollato dentro un nome, FP-061 ha
 * un nome a cui manca l'apertura. Non sono refusi stampati sulle carte — quelli
 * si riproducono fedelmente, «At the starting of the game» compreso — sono
 * errori del CMS di Bandai, e vanno corretti perche il nome sbagliato rende la
 * carta irrintracciabile.
 *
 * Il testo giusto di FP-061 e documentato nella sezione Q&A della sua stessa
 * pagina: `<Son Goku : Childhood>`.
 */
const CORREZIONI: Record<string, [string, string][]> = {
  'FP-058': [['Go</span>tenks', 'Gotenks']],
  'FP-061': [['<Krillin> or : Childhood>', '<Krillin> or <Son Goku : Childhood>']],
}

function correggi(cardNo: string, testo: string): string {
  let out = testo
  for (const [cerca, sostituisci] of CORREZIONI[cardNo] ?? []) out = out.replaceAll(cerca, sostituisci)
  return out
}

function parseSkills($: CheerioAPI, side: CardSide): string[] {
  const c = cell($, 'Skills')
  if (c.length === 0) return []

  let node = c.find(side === 'FRONT' ? '.data.is-front' : '.data.is-back').first()
  if (node.length === 0) node = c.find('.data').first()
  if (node.length === 0) return []

  // Sulle carte con errata la cella contiene anche un pulsante «Errata Notice»
  // che punta alla news di Bandai: e cromo dell'interfaccia, non testo della
  // carta. Si toglie su una COPIA, per non mutare l'albero condiviso da altre
  // letture della stessa pagina.
  node = node.clone()
  node.find('.cardNotesBtnCol').remove()

  const chunks =
    node
      .html()
      ?.split(/<br\s*\/?>/i)
      // `ripulisci` e non solo cheerio: il sito serve entita doppiamente
      // codificate con l'ampersand FULLWIDTH (`＆#039;`, `＆lt;DA＆gt;`). Per
      // l'HTML sono testo qualunque, quindi cheerio non le tocca e finirebbero
      // in database cosi come sono.
      // `.first()`: il selettore `div` prende il wrapper E ogni div annidato
      // nel chunk, e `.text()` su piu elementi concatena — il testo interno
      // finiva scritto due volte.
      .map((chunk) =>
        ripulisci(cheerio.load(`<div>${chunk}</div>`)('div').first().text())
          .replace(/\s+/g, ' ')
          .trim(),
      )
      .filter((s) => s.length > 0 && s !== EMPTY) ?? []

  // Il sito a volte spezza un'UNICA skill su piu <br> per andare a capo nel
  // layout, non per separarla dalla successiva. Servono DUE segnali per dire
  // che un frammento e la coda del precedente:
  //
  //   1. non inizia con un marcatore di skill (`[Auto]`, `(promemoria)`, `・`);
  //   2. il frammento precedente non e finito — non termina con `.` o `)`.
  //
  // Il solo primo segnale non basta, ed e un errore che si vede: la carta
  // Segnalino Energia ha due frasi complete di fila, la seconda delle quali
  // inizia con «Removing», e senza il secondo controllo venivano fuse in una
  // riga sola. Il caso vero da ricucire e l'opposto: «…you don't have to pay
  // the» + «cost.», dove il primo pezzo si interrompe a meta.
  const inizioSkill = /^[[(・《]/
  const fraseFinita = /[.)]$/
  const skills: string[] = []
  for (const chunk of chunks) {
    const precedente = skills[skills.length - 1]
    if (precedente !== undefined && !inizioSkill.test(chunk) && !fraseFinita.test(precedente)) {
      skills[skills.length - 1] = `${precedente} ${chunk}`
    } else {
      skills.push(chunk)
    }
  }
  return skills
}

function parseTraits($: CheerioAPI, side: CardSide): string[] {
  const raw = cellValue($, 'Special Traits', side)
  const t = clean(raw)
  if (t === null) return []
  return t
    .split('/')
    // Il sito alterna l'apostrofo dritto (U+0027) e quello tipografico (U+2019)
    // dentro lo STESSO nome di tratto. Senza normalizzare, un tratto diventa
    // due voci distinte in `Trait` e i filtri per tratto si spezzano in silenzio.
    .map((s) => s.replace(/’/g, "'").trim())
    .filter((s) => s.length > 0)
}

function parseSpecifiedCost($: CheerioAPI, side: CardSide): string[] {
  const c = cell($, 'Specified cost')
  if (c.length === 0) return []
  // Stessa disciplina degli altri campi: se la cella distingue le facce
  // leggiamo solo quella richiesta, altrimenti il valore è condiviso.
  const sided = c.find(side === 'FRONT' ? '.data.is-front' : '.data.is-back')
  const scope = sided.length > 0 ? sided.first() : c
  return scope.find('span.costIcon').map((_, el) => $(el).text().trim()).get().filter((s) => s.length > 0)
}

function parseFace($: CheerioAPI, side: CardSide, cardType: CardTypeName): ParsedFace {
  const nameNode = $(side === 'FRONT' ? '.cardName.is-front' : '.cardName.is-back').first()
  const name = ripulisci((nameNode.length > 0 ? nameNode : $('.cardName').first()).text())
    .replace(/\s+/g, ' ')
    .trim()

  const colorNode = cell($, 'Color').find('.colValue').first()
  // Il sito esprime l'assenza di colore in due modi insieme: il testo è `-`
  // ma l'attributo vale `no-color`. Preferiamo l'attributo perché è stabile
  // e leggibile a macchina, quindi va normalizzato anche quel sentinella.
  const rawColor = clean(colorNode.attr('data-color') ?? colorNode.text())
  const color = rawColor === 'no-color' ? null : rawColor
  const rawCost = cellValue($, 'Cost', side)
  const cost = toNumber(rawCost)

  return {
    side,
    name,
    color,
    // Nel catalogo Bandai il trattino significa 0 per Battle/Extra, ma
    // "non applicabile" per Leader ed Energy Marker.
    cost: cost ??
      ((cardType === 'BATTLE' || cardType === 'EXTRA') && rawCost.trim() === EMPTY ? 0 : null),
    specifiedCost: parseSpecifiedCost($, side),
    power: toNumber(cellValue($, 'Power', side)),
    comboPower: toNumber(cellValue($, 'Combo power', side)),
    skills: parseSkills($, side),
    traits: parseTraits($, side),
  }
}

function toCardType(raw: string | null): CardTypeName {
  switch ((raw ?? '').toUpperCase()) {
    case 'LEADER':
      return 'LEADER'
    case 'BATTLE':
      return 'BATTLE'
    case 'EXTRA':
      return 'EXTRA'
    case 'ENERGY MARKER':
      return 'ENERGY_MARKER'
    default:
      throw new Error(`tipo carta sconosciuto: ${raw}`)
  }
}

export function parseCardDetail(html: string): ParsedDetail {
  const $ = cheerio.load(html)

  const cardNo = $('.cardNo').first().text().trim()
  if (cardNo === '') throw new Error('pagina di dettaglio senza codice carta')

  // Distingue "il sito dichiara il valore vuoto" (la cella c'e, contiene «-»)
  // da "l'etichetta si e spostata" (la cella non c'e affatto). Solo il primo
  // caso e un dato legittimo: il secondo e markup del sito cambiato, e deve
  // far fallire rumorosamente invece di scrivere null/[] sopra dati corretti.
  for (const label of ['Card type', 'Color', 'Cost', 'Power', 'Special Traits', 'Skills']) {
    if (cell($, label).length === 0) {
      throw new Error(`cella «${label}» assente in ${cardNo}: markup del sito cambiato`)
    }
  }

  const cardType = toCardType(clean(cell($, 'Card type').find('.data').first().text()))

  const images: { side: CardSide; sourceUrl: string }[] = []
  // Il markup ha due forme: i Leader annidano fronte e retro in .cardImageImg,
  // le altre carte hanno una sola <img> figlia diretta di .cardImage. Leggere
  // solo la prima forma lascerebbe senza immagine ogni carta a faccia singola.
  const front =
    $('.cardImageImg.img-front img').attr('src') ?? $('.cardImage > img').first().attr('src')
  const back = $('.cardImageImg.img-back img').attr('src')
  if (front) images.push({ side: 'FRONT', sourceUrl: new URL(front, BASE_URL).toString() })
  if (back) images.push({ side: 'BACK', sourceUrl: new URL(back, BASE_URL).toString() })

  const isDoubleSided = images.some((i) => i.side === 'BACK')
  const grezze: ParsedFace[] = isDoubleSided
    ? [parseFace($, 'FRONT', cardType), parseFace($, 'BACK', cardType)]
    : [parseFace($, 'FRONT', cardType)]

  // Le correzioni si applicano qui, dove il codice carta e noto: `parseFace`
  // non lo vede.
  const faces: ParsedFace[] = grezze.map((f) => ({
    ...f,
    name: correggi(cardNo, f.name),
    skills: f.skills.map((s) => correggi(cardNo, s)),
  }))

  return {
    cardNo,
    rarity: clean($('.rarity').first().text()),
    cardType,
    obtainedFrom: clean(cell($, 'Where to get it').find('.data').first().text()),
    faces,
    images,
  }
}
