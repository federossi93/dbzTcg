import { coloreDiFaccia } from '@/lib/colore'
import { coloriAmmessi, type CartaPool } from '@/lib/mazzo'
import { prisma } from '@/lib/prisma'

/**
 * Il costruttore lavora su CARTE, non su stampe: il limite di 4 è per numero
 * di carta, e le art alternative non cambiano nulla nel mazzo. Si prende la
 * stampa base (`variant = ''`) come illustrazione.
 */
const SELECT = {
  cardNo: true,
  digitalCode: true,
  cardType: true,
  faces: {
    where: { side: 'FRONT' as const },
    select: { name: true, color: true, specifiedCost: true, cost: true, power: true, comboPower: true, skills: true },
  },
  images: { where: { side: 'FRONT' as const, variant: '' }, select: { localPath: true } },
}

export type CartaDelPool = CartaPool & {
  digitalCode: string | null
  tipo: string
  costo: number | null
  potenza: number | null
  potenzaCombo: number | null
  immagine: string | null
}

/** Le due `[Permanent]` che sostituiscono il limite di 4 (regola 6-1-4-3). */
const COPIE_ILLIMITATE = 'include as many copies of this card'

type Grezza = {
  cardNo: string
  digitalCode: string | null
  cardType: string
  faces: { name: string; color: string | null; specifiedCost: string[]; cost: number | null; power: number | null; comboPower: number | null; skills: string[] }[]
  images: { localPath: string | null }[]
}

function aCartaDelPool(c: Grezza): CartaDelPool | null {
  const f = c.faces[0]
  // FP-022 e FP-023: il sito non pubblica la scheda, quindi non hanno faccia
  // né colore. Nessun Leader potrebbe includerle, e restano fuori dal pool
  // invece di comparire e poi essere rifiutate.
  if (!f) return null

  const skills = f.skills.join(' ')
  return {
    cardNo: c.cardNo,
    digitalCode: c.digitalCode,
    nome: f.name,
    tipo: c.cardType,
    colore: coloreDiFaccia(f),
    copieIllimitate: skills.includes(COPIE_ILLIMITATE),
    dragonBall: skills.includes('[Dragon Ball]'),
    costo: f.cost,
    potenza: f.power,
    potenzaCombo: f.comboPower,
    immagine: c.images[0]?.localPath ?? null,
  }
}

/**
 * Il retro sta qui e non in `CartaDelPool` perché lo hanno solo i Leader:
 * metterlo nel tipo condiviso lo farebbe viaggiare come `null` anche sulle
 * carte del pool, che sono centinaia.
 */
export type Leader = CartaDelPool & { immagineRetro: string | null }

export async function listaLeader(): Promise<Leader[]> {
  const carte = await prisma.card.findMany({
    where: { cardType: 'LEADER' },
    select: {
      ...SELECT,
      // Non si può filtrare `side` in due modi nella stessa relazione, quindi
      // si prendono entrambe le facce e si sceglie qui.
      images: { where: { variant: '' }, select: { side: true, localPath: true } },
    },
    orderBy: { cardNo: 'asc' },
  })

  return carte
    .map((c) => {
      const carta = aCartaDelPool({ ...c, images: c.images.filter((i) => i.side === 'FRONT') })
      if (!carta) return null
      return { ...carta, immagineRetro: c.images.find((i) => i.side === 'BACK')?.localPath ?? null }
    })
    .filter((c) => c !== null)
}

/**
 * Il pool che quel Leader consente. Prende il COLORE del Leader e non un
 * colore qualunque: il Leader `ALL` (FP-030) li ammette tutti, e una funzione
 * che accettasse un colore solo si romperebbe proprio su di lui.
 */
export async function poolPerLeader(coloreLeader: string | null): Promise<CartaDelPool[]> {
  const ammessi = new Set(coloriAmmessi(coloreLeader))
  if (ammessi.size === 0) return []

  // Solo Battle ed Extra: gli Energy Marker sono 180 nel catalogo ma le regole
  // ufficiali non li mettono nel mazzo — te li porti a parte, come segnalini.
  const carte = await prisma.card.findMany({
    where: { cardType: { in: ['BATTLE', 'EXTRA'] } },
    select: SELECT,
    orderBy: { cardNo: 'asc' },
  })

  // Il filtro non può stare nella `where` di Prisma: per 7 carte il colore non
  // è nel database, si ricava dal costo specificato.
  return carte
    .map(aCartaDelPool)
    .filter((c): c is CartaDelPool => c !== null && c.colore !== null && ammessi.has(c.colore))
}
