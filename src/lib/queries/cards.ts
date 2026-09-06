import { coloreDiFaccia } from '@/lib/colore'
import { prisma } from '@/lib/prisma'
import type { Prisma } from '@/generated/prisma'

/**
 * EVENT (Release Event Pack) resta in database - `verify` lo segnala SKIP -
 * ma non ha mai dichiarato una singola stampa FRONT: e' vuoto alla fonte,
 * non contenuto inaccessibile. Offrirlo nel selettore porterebbe solo a un
 * vicolo cieco. Il filtro e' generale (almeno una stampa FRONT dichiarata),
 * non un caso speciale sul codice EVENT: cosi un set futuro annunciato ma
 * non ancora pubblicato (es. FB12) resta nascosto allo stesso modo finche'
 * non ha contenuto, senza bisogno di una lista di eccezioni da mantenere.
 */
export async function listSets() {
  return prisma.set.findMany({
    where: { listedImages: { some: { side: 'FRONT' } } },
    orderBy: [{ type: 'asc' }, { code: 'asc' }],
    select: { code: true, name: true },
  })
}

/**
 * I campi che la griglia e i filtri leggono davvero, e nient'altro. I testi
 * delle abilità, la faccia BACK, potenza e provenienza stanno nella scheda di
 * dettaglio, che li chiede a /api/carta quando serve (misurato: FB01 da 126 a
 * 37 kB, l'intero catalogo da 2.904 a 702 kB).
 *
 * `specifiedCost` si legge ma non viaggia: serve solo a `coloreDiFaccia`,
 * che deriva il colore delle 7 promo senza colore dichiarato.
 */
const SELECT_STAMPA = {
  variant: true,
  localPath: true,
  card: {
    select: {
      cardNo: true,
      rarity: true,
      cardType: true,
      faces: {
        where: { side: 'FRONT' as const },
        select: {
          name: true,
          color: true,
          cost: true,
          specifiedCost: true,
          traits: { select: { trait: { select: { name: true } } } },
        },
      },
      images: { where: { side: 'BACK' as const }, select: { variant: true, localPath: true } },
    },
  },
} as const

type StampaGrezza = Prisma.CardImageGetPayload<{ select: typeof SELECT_STAMPA }>

export function assembla(images: StampaGrezza[]) {
  const costruisci = (card: StampaGrezza['card']) => {
    const fronte = card.faces[0]
    return {
      card: { cardNo: card.cardNo, rarity: card.rarity, cardType: card.cardType },
      // FP-022 e FP-023 non hanno una scheda pubblicata: senza faccia, la
      // stampa si mostra lo stesso ma nessun filtro la prende.
      front: fronte
        ? {
            name: fronte.name,
            // Il sito non dichiara il colore di 7 carte promo, ma lo si ricava
            // dal costo specificato: senza, sarebbero invisibili a ogni filtro.
            color: coloreDiFaccia(fronte),
            cost: fronte.cost,
            // I nomi dei tratti viaggiano (50 kB sull'intero catalogo):
            // il filtro per tratto ne ha bisogno su tutte le carte visibili.
            tratti: fronte.traits.map((t) => t.trait.name),
          }
        : null,
    }
  }

  // Prisma restituisce un oggetto `card` NUOVO per ogni riga di `cardImage`:
  // su PROMO sono 731 stampe di 469 carte. Una scheda per carta unica, riusata
  // come STESSO riferimento in tutte le sue stampe: il serializzatore di React
  // la scrive una volta sola.
  const schede = new Map<string, ReturnType<typeof costruisci>>()
  const scheda = (card: StampaGrezza['card']) => {
    const gia = schede.get(card.cardNo)
    if (gia) return gia
    const nuova = costruisci(card)
    schede.set(card.cardNo, nuova)
    return nuova
  }

  return images.map((image) => ({
    ...scheda(image.card),
    image: { variant: image.variant, localPath: image.localPath },
    isAlternate: image.variant !== '',
    // Il retro appartiene alla STAMPA, non alla carta: l'art alternativa
    // FB01-001_p1 ha il proprio retro (_b_p1), e /api/carta conosce solo la
    // stampa base. Per questo resta qui (21 kB sull'intero catalogo).
    backImage: image.card.images.find((i) => i.variant === image.variant) ?? null,
  }))
}

/**
 * `getSetWithCards` risponde a una domanda diversa da "le carte di questo
 * set": risponde a "le stampe che QUESTO set ha dichiarato nella propria
 * lista" (`CardImage.listedInSetId`), non "tutte le stampe delle carte che
 * appartengono a questo set" (`Card.setId`). Le due cose divergono quando una
 * stampa e stata pubblicata altrove: FB01-004 appartiene a FB01, ma i suoi
 * alt-art sono stati dichiarati dalla lista Promo, quindi vanno mostrati
 * nella griglia di Promo, non in quella di FB01. Conseguenza voluta: la
 * stessa carta puo comparire nella griglia di due set diversi.
 *
 * `posizione` e la posizione di questa stampa nella lista ufficiale che l'ha
 * dichiarata: la lista e gia corretta cosi com'e, quindi ordinare per essa E'
 * preservarla, non ricalcolarla.
 */
export async function getSetWithCards(code: string) {
  const set = await prisma.set.findUnique({ where: { code: code.toUpperCase() } })
  if (!set) return null

  const images = await prisma.cardImage.findMany({
    where: { listedInSetId: set.id, side: 'FRONT' },
    orderBy: { posizione: 'asc' },
    select: SELECT_STAMPA,
  })

  return { ...set, printings: assembla(images) }
}

/**
 * Tutte le stampe FRONT dichiarate da qualunque set: la griglia di
 * /espansioni/tutte. Stesso ordine del selettore (tipo, poi codice) e, dentro
 * ogni set, la `posizione` della lista ufficiale — le stesse liste dei
 * singoli set, una dietro l'altra. EVENT resta fuori da sé: non ha mai
 * dichiarato una stampa FRONT.
 */
export async function catalogoCompleto() {
  const images = await prisma.cardImage.findMany({
    where: { listedInSetId: { not: null }, side: 'FRONT' },
    orderBy: [{ listedInSet: { type: 'asc' } }, { listedInSet: { code: 'asc' } }, { posizione: 'asc' }],
    select: SELECT_STAMPA,
  })
  return assembla(images)
}

export type SetWithCards = NonNullable<Awaited<ReturnType<typeof getSetWithCards>>>
export type Printing = SetWithCards['printings'][number]
