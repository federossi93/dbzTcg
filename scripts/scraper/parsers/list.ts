import * as cheerio from 'cheerio'
import { BASE_URL } from '../http'

export type CardSide = 'FRONT' | 'BACK'

export type ImageMeta = { side: CardSide; variant: string }

export type ParsedListEntry = {
  cardNo: string
  name: string
  side: CardSide
  variant: string
  sourceUrl: string
}

export type ParsedList = {
  expectedCount: number | null
  entries: ParsedListEntry[]
}

export function deriveImageMeta(cardNo: string, fileName: string): ImageMeta {
  const base = fileName.replace(/\.webp$/i, '')
  if (!base.startsWith(cardNo)) {
    throw new Error(`l'immagine ${fileName} non appartiene alla carta ${cardNo}`)
  }

  let rest = base.slice(cardNo.length)
  let side: CardSide = 'FRONT'

  if (rest.startsWith('_b')) {
    side = 'BACK'
    rest = rest.slice(2)
  } else if (rest.startsWith('_f')) {
    rest = rest.slice(2)
  }

  return { side, variant: rest }
}

/** Testo della pagina di guardia che il sito serve per una categoria "troppo grande" da elencare. */
const GUARDIA_TROPPI_RISULTATI = 'Too many search results'

export function parseCardList(html: string): ParsedList {
  const $ = cheerio.load(html)

  const rawCount = $('.resultTxt .num').first().text().trim()
  const expectedCount = rawCount === '' ? null : Number(rawCount)

  // Assenza di griglia E di conteggio ha due possibili cause, e vanno
  // distinte: la pagina di guardia del sito (categoria non enumerabile, testo
  // riconoscibile) oppure un markup cambiato che rompe silenziosamente il
  // parser. Solo la prima e legittima; la seconda deve far fallire subito,
  // non restituire una lista vuota che verify scambierebbe per completezza.
  if ($('li.cardItem').length === 0 && rawCount === '') {
    if (html.includes(GUARDIA_TROPPI_RISULTATI)) {
      return { expectedCount: null, entries: [] }
    }
    throw new Error('pagina lista senza griglia carte e senza conteggio: markup del sito cambiato')
  }

  const entries: ParsedListEntry[] = []

  $('li.cardItem').each((_, el) => {
    const detailHref = $(el).find('a[data-src]').attr('data-src')
    const imgSrc = $(el).find('img[data-src]').attr('data-src')
    const alt = $(el).find('img').attr('alt')?.trim() ?? ''
    if (!detailHref || !imgSrc) return

    const cardNo = new URL(detailHref, BASE_URL).searchParams.get('card_no')
    if (!cardNo) return

    const sourceUrl = new URL(imgSrc, BASE_URL).toString()
    const fileName = sourceUrl.split('/').pop() ?? ''
    const { side, variant } = deriveImageMeta(cardNo, fileName)
    const name = alt.startsWith(cardNo) ? alt.slice(cardNo.length).trim() : alt

    entries.push({ cardNo, name, side, variant, sourceUrl })
  })

  return { expectedCount, entries }
}
