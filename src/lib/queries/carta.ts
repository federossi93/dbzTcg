import { coloreDiFaccia } from '@/lib/colore'
import { prisma } from '@/lib/prisma'
import { traduciRiga } from '@/lib/traduzioni/frasi'

/**
 * La scheda di UNA carta, per l'anteprima del costruttore di mazzi.
 *
 * Esiste separata da `poolPerLeader` per una ragione di peso: mettere le
 * abilità nel pool porterebbe un Leader monocolore da 58 kB a 205 e quello
 * multicolore da 283 kB a oltre un megabyte, per un testo che si legge una
 * carta alla volta. Qui sono ~1 kB, chiesti solo per la carta che si guarda.
 *
 * Torna ENTRAMBE le versioni del testo, non quella della lingua corrente:
 * così il commutatore IT/EN resta immediato senza richiedere di nuovo nulla,
 * e la cache del client non ha bisogno di sapere in che lingua sta.
 */
/** Una faccia: il fronte, oppure il retro Awakened dei Leader. */
export type FacciaCarta = {
  nome: string
  colore: string | null
  costo: number | null
  costoSpecificato: string[]
  potenza: number | null
  potenzaCombo: number | null
  tratti: string[]
  skills: string[]
  skillsIt: (string | null)[]
  immagine: string | null
}

export type SchedaCarta = FacciaCarta & {
  cardNo: string
  tipo: string
  rarita: string | null
  ottenutaDa: string | null
  /** Solo i Leader ce l'hanno: per tutte le altre carte resta `null`. */
  retro: FacciaCarta | null
}

export async function schedaCarta(cardNo: string): Promise<SchedaCarta | null> {
  const carta = await prisma.card.findUnique({
    where: { cardNo },
    select: {
      cardNo: true,
      cardType: true,
      rarity: true,
      obtainedFrom: true,
      faces: {
        select: {
          side: true,
          name: true,
          color: true,
          specifiedCost: true,
          cost: true,
          power: true,
          comboPower: true,
          skills: true,
          traits: { select: { trait: { select: { name: true } } } },
        },
      },
      images: { where: { variant: '' }, select: { side: true, localPath: true } },
    },
  })

  // FP-022 e FP-023 esistono nell'elenco ufficiale ma non hanno una scheda
  // pubblicata: senza faccia non c'è niente da mostrare in anteprima.
  const fronte = carta?.faces.find((f) => f.side === 'FRONT')
  if (!carta || !fronte) return null

  type Grezza = (typeof carta.faces)[number]
  const aFaccia = (f: Grezza, immagine: string | null): FacciaCarta => ({
    nome: f.name,
    colore: coloreDiFaccia(f),
    costo: f.cost,
    costoSpecificato: f.specifiedCost,
    potenza: f.power,
    potenzaCombo: f.comboPower,
    tratti: f.traits.map((t) => t.trait.name),
    skills: f.skills,
    // `skillsIt` viaggia allineata per indice a `skills`, con `null` dove la
    // riga non è tradotta: è lo stesso contratto di `queries/cards.ts`, così
    // l'anteprima e la scheda rendono le abilità con lo stesso componente.
    skillsIt: f.skills.map(traduciRiga),
    immagine,
  })

  const immagine = (lato: string) => carta.images.find((i) => i.side === lato)?.localPath ?? null
  const retro = carta.faces.find((f) => f.side === 'BACK')

  return {
    ...aFaccia(fronte, immagine('FRONT')),
    cardNo: carta.cardNo,
    tipo: carta.cardType,
    rarita: carta.rarity,
    ottenutaDa: carta.obtainedFrom,
    retro: retro ? aFaccia(retro, immagine('BACK')) : null,
  }
}
