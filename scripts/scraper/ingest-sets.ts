import { prisma } from '../../src/lib/prisma'
import { BASE_URL, fetchHtml } from './http'
import { parseSetsDetailed } from './parsers/sets'
import type { ParseSetsResult } from './parsers/sets'

export async function ingestSets(
  opts: { cacheDir?: string } = {},
): Promise<{ salvati: number; scartate: ParseSetsResult['scartate'] }> {
  // Pagina indice: deve essere riletta a ogni esecuzione, altrimenti un
  // nuovo set pubblicato dal sito non verrebbe mai scoperto.
  const html = await fetchHtml(BASE_URL, { cacheDir: opts.cacheDir, maxAgeMs: 0 })
  const { sets, scartate } = parseSetsDetailed(html)

  for (const s of sets) {
    await prisma.set.upsert({
      where: { officialCategoryId: s.officialCategoryId },
      create: s,
      update: { code: s.code, name: s.name, type: s.type },
    })
  }

  return { salvati: sets.length, scartate }
}

if (process.argv[1]?.endsWith('ingest-sets.ts')) {
  ingestSets()
    .then(async (r) => {
      console.log(`set salvati: ${r.salvati}`)
      if (r.scartate.length > 0) {
        // Una famiglia nuova o un'etichetta in un formato mai visto sparirebbe
        // in silenzio senza questo avviso: il conteggio "ok" resterebbe muto
        // sul fatto che qualcosa e stato scartato.
        console.warn(`\n${r.scartate.length} voci scartate dal menu filtri (formato non riconosciuto):`)
        for (const s of r.scartate) console.warn(`  "${s.label}" (id=${s.officialCategoryId ?? '-'})`)
      }
      await prisma.$disconnect()
    })
    .catch(async (err) => {
      console.error(err)
      await prisma.$disconnect()
      process.exit(1)
    })
}
