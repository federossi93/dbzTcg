import * as cheerio from 'cheerio'

export type SetType = 'BOOSTER' | 'STORY_BOOSTER' | 'MANGA_BOOSTER' | 'STARTER_DECK' | 'PROMO' | 'EVENT_PACK'

export type ParsedSet = {
  code: string
  name: string
  type: SetType
  officialCategoryId: number
}

const PREFIX_TO_TYPE: Record<string, SetType> = {
  FB: 'BOOSTER',
  ST: 'STORY_BOOSTER',
  SB: 'MANGA_BOOSTER',
  FS: 'STARTER_DECK',
}

const SPECIAL_CATEGORIES: Record<string, { code: string; type: SetType }> = {
  'Promotion Card': { code: 'PROMO', type: 'PROMO' },
  'Release Event Pack': { code: 'EVENT', type: 'EVENT_PACK' },
}

export type ParseSetsResult = {
  sets: ParsedSet[]
  /** Voci scartate: nuova famiglia di codici o etichetta in un formato mai visto. */
  scartate: { label: string; officialCategoryId: number | null }[]
}

export function parseSetsDetailed(html: string): ParseSetsResult {
  const $ = cheerio.load(html)
  const sets: ParsedSet[] = []
  const scartate: ParseSetsResult['scartate'] = []
  const seen = new Set<number>()

  $('a[data-val]').each((_, el) => {
    const rawVal = $(el).attr('data-val') ?? ''
    const label = $(el).text().trim()
    // `Number("")` vale 0, e `Number.isInteger(0)` e vero: senza un test
    // esplicito sulla stringa grezza, la voce "ALL" (data-val vuoto, se
    // presente) verrebbe scambiata per la categoria con id 0 invece di
    // essere esclusa.
    if (!/^\d+$/.test(rawVal)) return
    const officialCategoryId = Number(rawVal)
    if (seen.has(officialCategoryId)) return

    const withCode = label.match(/^(.*)\s*\[([A-Z]{2}\d{2})\]$/)
    if (withCode) {
      const code = withCode[2]
      const type = PREFIX_TO_TYPE[code.slice(0, 2)]
      if (!type) {
        scartate.push({ label, officialCategoryId })
        return
      }
      seen.add(officialCategoryId)
      sets.push({ code, name: withCode[1].trim(), type, officialCategoryId })
      return
    }

    const special = SPECIAL_CATEGORIES[label]
    if (special) {
      seen.add(officialCategoryId)
      sets.push({ code: special.code, name: label, type: special.type, officialCategoryId })
      return
    }

    // Una voce che non e ne "Nome [XX00]" ne una delle categorie speciali
    // note e una famiglia nuova o un cambio di formato: va segnalata, non
    // fatta sparire in silenzio.
    scartate.push({ label, officialCategoryId })
  })

  return { sets, scartate }
}

export function parseSets(html: string): ParsedSet[] {
  return parseSetsDetailed(html).sets
}
