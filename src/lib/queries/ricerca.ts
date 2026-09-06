import { prisma } from '@/lib/prisma'
import { MIN_TESTO, normalizza } from '@/lib/search'
import { traduciRiga } from '@/lib/traduzioni/frasi'

type Voce = { cardNo: string; testo: string }

/**
 * Seriale → testo normalizzato di tutte le righe di abilità, inglese E
 * italiano. In memoria e non ILIKE in Postgres per una ragione sola: le
 * traduzioni italiane non stanno nel database — vivono in frasi.json,
 * indicizzate per riga inglese — e una ILIKE coprirebbe una lingua sola.
 * Misurato: costruzione 164 ms una volta per processo, poi ogni ricerca
 * sotto il millisecondo su 2.054 carte; l'ILIKE scartata faceva 7–12 ms.
 *
 * ponytail: l'indice vive quanto il processo — dopo una re-ingestion va
 * riavviato il server. La ingestion è già un'operazione da server fermo.
 */
let indice: Promise<Voce[]> | null = null

/** Solo per i test, che ripopolano il database fra un caso e l'altro. */
export function invalidaIndice() {
  indice = null
}

async function costruisci(): Promise<Voce[]> {
  const carte = await prisma.card.findMany({
    select: { cardNo: true, faces: { select: { skills: true } } },
  })
  return carte.map((c) => {
    const righe = c.faces.flatMap((f) => f.skills)
    const italiane = righe.map(traduciRiga).filter((r): r is string => r !== null)
    return { cardNo: c.cardNo, testo: normalizza([...righe, ...italiane].join(' ')) }
  })
}

export async function cercaTesto(q: string): Promise<string[]> {
  const qn = normalizza(q)
  if (qn.length < MIN_TESTO) return []
  indice ??= costruisci()
  return (await indice).filter((v) => v.testo.includes(qn)).map((v) => v.cardNo)
}
