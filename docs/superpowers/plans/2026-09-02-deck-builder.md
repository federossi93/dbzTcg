# Costruttore di mazzi — piano di implementazione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Costruire un mazzo legale di Fusion World scegliendo prima un Leader e poi solo carte che quel Leader consente, con le mosse illegali bloccate invece che segnalate dopo.

**Architecture:** Le regole vivono in un modulo di funzioni pure (`src/lib/mazzo.ts`), testabile senza React né database. I mazzi stanno in `localStorage` con la stessa meccanica gia usata da `collezione.ts` e `lingua.ts` (`useSyncExternalStore`), in una forma piatta che si trasporta su due tabelle Prisma senza riscrivere il costruttore. Il pool si carica dal server per colore del Leader — le regole stesse rendono inutile il resto — e ricerca e filtri restano lato client come nel catalogo.

**Tech Stack:** Next.js 16.3.4, React 19.2.8, TypeScript, Tailwind CSS 4.3.3, Prisma 7.10.0, PostgreSQL 17, Vitest 4.1.11.

**Spec:** `docs/superpowers/specs/2026-09-02-deck-builder-design.md`

## Global Constraints

- **Il progetto non e un repository git.** Ogni task si chiude con un passo di **verifica eseguita**, non con un commit. Non eseguire `git init` senza chiederlo.
- **Nei test non incollare il testo integrale delle skill delle carte** (materiale protetto di Bandai): asserire su prefissi, conteggi ed etichette.
- **Le regole di gioco sono quelle citate nella spec**, dal *Comprehensive Rules* §6-1. Non inventarne altre e non fidarsi di riassunti trovati online: omettono che il Leader sta fuori dalle 50-60.
- **Il limite di 4 copie e per numero di carta**, mai per stampa. Contare le stampe produce mazzi illegali.
- **Prisma resta fissato a `7.10.0`**, sia `prisma` sia `@prisma/client`.
- Il flusso di lavoro del progetto (`CLAUDE.md`): il codice lo scrive Opus, la review finale la fa Fable.

---

## Struttura dei file

| File | Responsabilita |
|---|---|
| `src/lib/colore.ts` | **Nuovo.** Colore effettivo di una faccia, ricavato dal costo specificato quando la fonte non lo dichiara. |
| `src/lib/queries/cards.ts` | **Modifica.** Usa `colore.ts`, cosi il filtro colore del catalogo smette di saltare 7 carte. |
| `src/lib/mazzo.ts` | **Nuovo.** Le regole: colori ammessi, se una carta si puo aggiungere, cosa manca perche il mazzo sia legale. |
| `src/lib/mazzi.ts` | **Nuovo.** Il negozio dei mazzi salvati (localStorage + `useSyncExternalStore`). |
| `src/lib/queries/mazzo.ts` | **Nuovo.** `listaLeader()` e `poolPerLeader(coloreLeader)`. |
| `src/app/decks/page.tsx` | **Nuovo.** Elenco dei mazzi salvati. |
| `src/app/decks/[id]/page.tsx` | **Nuovo.** Il costruttore. |
| `src/components/ScegliLeader.tsx` | **Nuovo.** La colonna destra al passo 1. |
| `src/components/Costruttore.tsx` | **Nuovo.** Pool a sinistra, mazzo a destra. |
| `src/components/NavBar.tsx` | **Modifica.** La voce «Decks» diventa un link. |
| `tests/lib/colore.test.ts`, `mazzo.test.ts`, `mazzi.test.ts` | **Nuovi.** |
| `tests/queries/mazzo.test.ts` | **Nuovo.** |

---

## Task 1: Il colore che la fonte non dichiara

Sette carte (FP-009, FP-010, FP-011, FP-013, FP-014, FP-015, FP-026) hanno `color = null` perche il sito le pubblica cosi. Il colore e pero ricavabile dal costo specificato. **Questo task non serve solo al costruttore**: oggi il filtro colore della pagina espansioni salta quelle sette carte in silenzio.

**Files:**
- Create: `src/lib/colore.ts`
- Modify: `src/lib/queries/cards.ts` (dove si costruisce `front`/`back`)
- Test: `tests/lib/colore.test.ts`

**Interfaces:**
- Produce: `coloreDiFaccia(faccia: { color: string | null; specifiedCost: string[] }): string | null`

- [x] **Step 1: Scrivere il test che fallisce**

```ts
import { expect, test } from 'vitest'
import { coloreDiFaccia } from '@/lib/colore'

test('il colore dichiarato vince sempre', () => {
  expect(coloreDiFaccia({ color: 'Red', specifiedCost: ['G'] })).toBe('Red')
})

/**
 * Sette carte hanno `color = null` perche il sito le pubblica con
 * `data-color="no-color"`. La corrispondenza simbolo→colore e verificata su
 * 2.131 osservazioni del catalogo: nessun simbolo mappa su due colori.
 */
test('senza colore dichiarato lo ricava dal costo specificato', () => {
  expect(coloreDiFaccia({ color: null, specifiedCost: ['R'] })).toBe('Red')
  expect(coloreDiFaccia({ color: null, specifiedCost: ['G', 'G', 'G'] })).toBe('Green')
  expect(coloreDiFaccia({ color: null, specifiedCost: ['U'] })).toBe('Blue')
  expect(coloreDiFaccia({ color: null, specifiedCost: ['B'] })).toBe('Black')
  expect(coloreDiFaccia({ color: null, specifiedCost: ['Y'] })).toBe('Yellow')
})

/** FP-022 e FP-023 non hanno faccia: niente da ricavare, e va detto. */
test('senza colore ne costo resta null invece di inventare', () => {
  expect(coloreDiFaccia({ color: null, specifiedCost: [] })).toBeNull()
})

/** Un costo di due colori diversi non identifica un colore: meglio null. */
test('un costo ambiguo non produce un colore a caso', () => {
  expect(coloreDiFaccia({ color: null, specifiedCost: ['R', 'G'] })).toBeNull()
})
```

- [x] **Step 2: Verificare che fallisca**

Run: `npx vitest run tests/lib/colore.test.ts` → FAIL, modulo inesistente.

- [x] **Step 3: Scrivere il modulo**

```ts
/**
 * Il colore effettivo di una faccia.
 *
 * Sette carte promo hanno `color = null` perche il sito le pubblica con
 * `data-color="no-color"`: il parser e fedele, la lacuna e a monte. Il colore
 * e pero scritto nel costo specificato, e la corrispondenza e univoca —
 * verificata su 2.131 osservazioni del catalogo, nessun simbolo su due colori.
 *
 * Vive qui e non nel costruttore di mazzi perche il difetto e generale: senza
 * questa funzione il filtro colore del catalogo salta quelle sette carte.
 */
const COLORE_DEL_SIMBOLO: Record<string, string> = {
  B: 'Black',
  G: 'Green',
  R: 'Red',
  U: 'Blue',
  Y: 'Yellow',
}

export function coloreDiFaccia(faccia: { color: string | null; specifiedCost: string[] }): string | null {
  if (faccia.color) return faccia.color

  const colori = new Set(faccia.specifiedCost.map((s) => COLORE_DEL_SIMBOLO[s]).filter(Boolean))
  // Un costo che mescola due colori non identifica la carta: dichiarare `null`
  // e piu onesto che scegliere il primo simbolo.
  return colori.size === 1 ? [...colori][0]! : null
}
```

- [x] **Step 4: Verificare che passi**

Run: `npx vitest run tests/lib/colore.test.ts` → PASS.

- [x] **Step 5: Usarlo nel query layer**

In `src/lib/queries/cards.ts`, dentro `costruisci`, sostituire la faccia grezza con una che porta il colore effettivo:

```ts
import { coloreDiFaccia } from '@/lib/colore'

// dentro conTraduzioni, o subito prima:
const conColore = <T extends { color: string | null; specifiedCost: string[] }>(f: T) => ({
  ...f,
  color: coloreDiFaccia(f),
})
```

Applicarla a `front` e `back` prima di `conTraduzioni`.

- [x] **Step 6: Verifica eseguita**

```bash
npx tsc --noEmit && npm test
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/espansioni/promo
```

Poi, sulla pagina PROMO, filtrare per Rosso e controllare che **FP-009 e FP-013 ora compaiano**: prima erano invisibili a ogni filtro di colore.

---

## Task 2: Le regole del mazzo

**Files:**
- Create: `src/lib/mazzo.ts`
- Test: `tests/lib/mazzo.test.ts`

**Interfaces:**
- Produce: `type Mazzo`, `type CartaPool`, `coloriAmmessi`, `puoAggiungere`, `problemi`, `totaleCarte`

- [x] **Step 1: Scrivere i test che falliscono**

```ts
import { expect, test } from 'vitest'
import { coloriAmmessi, problemi, puoAggiungere, totaleCarte, type CartaPool, type Mazzo } from '@/lib/mazzo'

const carta = (cardNo: string, extra: Partial<CartaPool> = {}): CartaPool => ({
  cardNo,
  nome: 'X',
  colore: 'Red',
  copieIllimitate: false,
  dragonBall: false,
  ...extra,
})

const mazzo = (carte: Record<string, number>, leader = 'L-RED'): Mazzo => ({
  id: '1',
  nome: 'test',
  leader,
  carte,
  creato: '',
  aggiornato: '',
})

test('un Leader ammette il proprio colore, quello ALL li ammette tutti', () => {
  expect(coloriAmmessi('Red')).toEqual(['Red'])
  expect(coloriAmmessi('ALL')).toEqual(['Black', 'Blue', 'Green', 'Red', 'Yellow'])
})

test('la quinta copia della stessa carta e bloccata', () => {
  expect(puoAggiungere(mazzo({ 'FB01-020': 3 }), carta('FB01-020'), 'Red')).toBe(true)
  expect(puoAggiungere(mazzo({ 'FB01-020': 4 }), carta('FB01-020'), 'Red')).toBe(
    'gia 4 copie di FB01-020, il massimo consentito',
  )
})

/**
 * Due carte ricadono sotto la regola 6-1-4-3: le loro `[Permanent]`
 * sostituiscono il limite di 4. Bloccarle sarebbe sbagliato proprio su di esse.
 */
test('la carta a copie illimitate non ha limite', () => {
  const c = carta('FB05-001', { copieIllimitate: true })
  expect(puoAggiungere(mazzo({ 'FB05-001': 9 }), c, 'Red')).toBe(true)
})

test('le carte [Dragon Ball] sono illimitate per numero ma al massimo 7 in totale', () => {
  const db = (n: string) => carta(n, { dragonBall: true })
  // Il pool va passato, o `totaleDragonBall` conta zero e il test passerebbe
  // per il motivo sbagliato invece che perche la regola funziona.
  const pool = new Map([db('DB-1'), db('DB-2'), db('DB-3')].map((c) => [c.cardNo, c]))
  expect(puoAggiungere(mazzo({ 'DB-1': 6 }), db('DB-1'), 'Red', pool)).toBe(true)
  expect(puoAggiungere(mazzo({ 'DB-1': 4, 'DB-2': 3 }), db('DB-3'), 'Red', pool)).toBe(
    'gia 7 carte [Dragon Ball], il massimo consentito',
  )
})

test('un colore fuori dal Leader e rifiutato', () => {
  expect(puoAggiungere(mazzo({}), carta('X', { colore: 'Blue' }), 'Red')).toBe(
    'il tuo Leader non e Blue',
  )
})

test('la sessantunesima carta e bloccata', () => {
  expect(puoAggiungere(mazzo({ pieno: 60 }), carta('altra'), 'Red')).toBe(
    'il mazzo ha gia 60 carte, il massimo consentito',
  )
})

/** Sotto le 50 si sta ancora costruendo: e un avanzamento, non un errore. */
test('problemi elenca cosa manca perche il mazzo sia legale', () => {
  expect(problemi(mazzo({ a: 49 }))).toEqual(['servono almeno 50 carte, ne hai 49'])
  expect(problemi(mazzo({ a: 4, b: 46 }))).toEqual([])
  expect(problemi({ ...mazzo({ a: 50 }), leader: '' })).toContain('serve un Leader')
})

test('totaleCarte somma le copie, non le voci', () => {
  expect(totaleCarte(mazzo({ a: 4, b: 2 }))).toBe(6)
})
```

- [x] **Step 2: Verificare che falliscano**

Run: `npx vitest run tests/lib/mazzo.test.ts` → FAIL.

- [x] **Step 3: Scrivere il modulo**

```ts
/**
 * Le regole di costruzione, dal Comprehensive Rules §6-1. Funzioni pure: si
 * testano senza React e senza database, ed e la ragione per cui stanno qui e
 * non dentro un componente.
 */
export const COLORI = ['Black', 'Blue', 'Green', 'Red', 'Yellow'] as const

export const MIN_CARTE = 50
export const MAX_CARTE = 60
export const MAX_COPIE = 4
export const MAX_DRAGON_BALL = 7

export type Mazzo = {
  id: string
  nome: string
  leader: string
  carte: Record<string, number>
  creato: string
  aggiornato: string
}

/** Cio che serve del pool per decidere: non l'intera carta. */
export type CartaPool = {
  cardNo: string
  nome: string
  colore: string | null
  /** `[Permanent] You can include as many copies of this card...` (6-1-4-3) */
  copieIllimitate: boolean
  /** `[Dragon Ball]`: copie illimitate per numero, max 7 in totale (6-1-4-3) */
  dragonBall: boolean
}

/** 6-1-4-1. Il Leader `ALL` (FP-030) non esclude nulla. */
export function coloriAmmessi(coloreLeader: string | null): string[] {
  if (coloreLeader === 'ALL') return [...COLORI]
  return coloreLeader ? [coloreLeader] : []
}

export const totaleCarte = (m: Mazzo) => Object.values(m.carte).reduce((a, b) => a + b, 0)

const totaleDragonBall = (m: Mazzo, pool: Map<string, CartaPool>) =>
  Object.entries(m.carte).reduce((a, [n, q]) => a + (pool.get(n)?.dragonBall ? q : 0), 0)

/**
 * `true`, oppure il MOTIVO del rifiuto. Non un booleano: lo stesso valore
 * spegne il pulsante e spiega perche, e due funzioni separate finirebbero per
 * divergere.
 *
 * `pool` serve solo a contare le [Dragon Ball] gia nel mazzo; per tutto il
 * resto basta la carta.
 */
export function puoAggiungere(
  m: Mazzo,
  c: CartaPool,
  coloreLeader: string | null,
  pool: Map<string, CartaPool> = new Map(),
): true | string {
  if (totaleCarte(m) >= MAX_CARTE) return `il mazzo ha gia ${MAX_CARTE} carte, il massimo consentito`

  const ammessi = coloriAmmessi(coloreLeader)
  if (!c.colore || !ammessi.includes(c.colore)) return `il tuo Leader non e ${c.colore ?? 'di questo colore'}`

  const quante = m.carte[c.cardNo] ?? 0

  if (c.dragonBall) {
    if (totaleDragonBall(m, pool) >= MAX_DRAGON_BALL)
      return `gia ${MAX_DRAGON_BALL} carte [Dragon Ball], il massimo consentito`
    return true
  }
  if (c.copieIllimitate) return true
  if (quante >= MAX_COPIE) return `gia ${MAX_COPIE} copie di ${c.cardNo}, il massimo consentito`

  return true
}

/** Cosa manca perche il mazzo sia legale. Vuoto = pronto. */
export function problemi(m: Mazzo): string[] {
  const out: string[] = []
  if (!m.leader) out.push('serve un Leader')
  const n = totaleCarte(m)
  if (n < MIN_CARTE) out.push(`servono almeno ${MIN_CARTE} carte, ne hai ${n}`)
  if (n > MAX_CARTE) out.push(`al massimo ${MAX_CARTE} carte, ne hai ${n}`)
  return out
}
```

- [x] **Step 4: Verificare che passino**

Run: `npx vitest run tests/lib/mazzo.test.ts` → PASS, 8 test.

- [x] **Step 5: Verifica eseguita**

```bash
npx tsc --noEmit && npm run lint && npm test
```

---

## Task 3: Il negozio dei mazzi

**Files:**
- Create: `src/lib/mazzi.ts`
- Test: `tests/lib/mazzi.test.ts`

**Interfaces:**
- Consuma: `type Mazzo` dal Task 2.
- Produce: `useMazzi()`, `useMazzo(id)`, `creaMazzo(nome)`, `salvaMazzo(m)`, `eliminaMazzo(id)`

- [x] **Step 1: Scrivere il test che fallisce**

Sullo schema di `tests/lib/collezione.test.ts`, con `localStorage` finto:

```ts
import { beforeAll, expect, test } from 'vitest'

const archivio = new Map<string, string>()
beforeAll(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => archivio.get(k) ?? null,
      setItem: (k: string, v: string) => void archivio.set(k, v),
    },
  })
})

const { creaMazzo, salvaMazzo, eliminaMazzo, leggiMazzi } = await import('@/lib/mazzi')

test('un mazzo creato si ritrova dopo il ricaricamento', () => {
  const m = creaMazzo('Rosso aggro')
  expect(leggiMazzi().map((x) => x.id)).toContain(m.id)
  expect(JSON.parse(archivio.get('dbztcg:mazzi')!)).toHaveLength(1)
})

test('salvare aggiorna la data e non duplica la voce', () => {
  const m = creaMazzo('Blu')
  salvaMazzo({ ...m, carte: { 'FB01-020': 2 } })
  const salvati = leggiMazzi().filter((x) => x.id === m.id)
  expect(salvati).toHaveLength(1)
  expect(salvati[0]!.carte).toEqual({ 'FB01-020': 2 })
})

test('eliminare toglie solo quello indicato', () => {
  const a = creaMazzo('A')
  const b = creaMazzo('B')
  eliminaMazzo(a.id)
  const id = leggiMazzi().map((x) => x.id)
  expect(id).not.toContain(a.id)
  expect(id).toContain(b.id)
})
```

- [x] **Step 2: Verificare che fallisca**

Run: `npx vitest run tests/lib/mazzi.test.ts` → FAIL.

- [x] **Step 3: Scrivere il modulo**

```ts
'use client'

import { useSyncExternalStore } from 'react'
import type { Mazzo } from '@/lib/mazzo'

const CHIAVE = 'dbztcg:mazzi'

/**
 * I mazzi salvati. Stesso schema di `collezione.ts` e `lingua.ts`: negozio di
 * modulo con `useSyncExternalStore`, niente context da montare.
 *
 * La forma e piatta e senza riferimenti agli oggetti carta apposta: passare a
 * due tabelle `Deck`/`DeckCard` sara una trasposizione, non una riscrittura.
 *
 * ponytail: niente sincronizzazione fra dispositivi ne condivisione finche non
 * ci sono account e tabelle.
 */
let mazzi: Mazzo[] = []
let caricati = false
const ascoltatori = new Set<() => void>()

function carica() {
  if (caricati) return
  caricati = true
  try {
    const grezzo = localStorage.getItem(CHIAVE)
    if (grezzo) mazzi = JSON.parse(grezzo) as Mazzo[]
  } catch {
    // localStorage negato o contenuto illeggibile: si riparte da zero invece
    // di far fallire il render.
  }
}

function scrivi(nuovi: Mazzo[]) {
  // Riferimento NUOVO a ogni scrittura e STABILE fra una e l'altra: se
  // `getSnapshot` restituisse un array diverso a ogni chiamata, React
  // rientrerebbe in render all'infinito.
  mazzi = nuovi
  try {
    localStorage.setItem(CHIAVE, JSON.stringify(nuovi))
  } catch {
    // Storage pieno o negato: la modifica vale per questa sessione.
  }
  for (const avvisa of ascoltatori) avvisa()
}

/** Sincrona e senza hook: e la porta d'ingresso dei test. */
export function leggiMazzi(): Mazzo[] {
  carica()
  return mazzi
}

export function creaMazzo(nome: string): Mazzo {
  const ora = new Date().toISOString()
  const m: Mazzo = { id: crypto.randomUUID(), nome, leader: '', carte: {}, creato: ora, aggiornato: ora }
  scrivi([...leggiMazzi(), m])
  return m
}

export function salvaMazzo(m: Mazzo) {
  const aggiornato = { ...m, aggiornato: new Date().toISOString() }
  scrivi(leggiMazzi().map((x) => (x.id === m.id ? aggiornato : x)))
  return aggiornato
}

export function eliminaMazzo(id: string) {
  scrivi(leggiMazzi().filter((x) => x.id !== id))
}

const VUOTI: Mazzo[] = []

function iscrivi(avvisa: () => void) {
  ascoltatori.add(avvisa)
  return () => void ascoltatori.delete(avvisa)
}

/** Il server non ha localStorage: li l'elenco e vuoto, e si popola dopo l'idratazione. */
export function useMazzi(): Mazzo[] {
  return useSyncExternalStore(iscrivi, leggiMazzi, () => VUOTI)
}

export function useMazzo(id: string): Mazzo | undefined {
  return useMazzi().find((m) => m.id === id)
}
```

- [x] **Step 4: Verificare che passi**

Run: `npx vitest run tests/lib/mazzi.test.ts` → PASS.

- [x] **Step 5: Verifica eseguita**

```bash
npx tsc --noEmit && npm test
```

---

## Task 4: Le query di Leader e pool

**Files:**
- Create: `src/lib/queries/mazzo.ts`
- Test: `tests/queries/mazzo.test.ts`

**Interfaces:**
- Produce: `listaLeader()`, `poolPerLeader(coloreLeader: string | null)`
- Entrambe restituiscono `CartaPool` piu `immagine: string | null`.

**La firma e `poolPerLeader`, non `poolPerColore`.** Il Leader `ALL` (FP-030)
ammette ogni colore: una funzione che prende un colore solo si sarebbe rotta
proprio su di lui. `poolPerLeader` chiama `coloriAmmessi` e filtra su
quell'insieme, quindi il caso `ALL` e gestito dalle stesse regole invece che da
un ramo speciale nell'interfaccia.

- [x] **Step 1: Scrivere i test che falliscono**

Sullo schema di `tests/queries/getSetWithCards.test.ts` (usa `reset()` e semina). Asserire:
- `listaLeader()` restituisce solo `cardType = 'LEADER'`, una voce per `cardNo` (non per stampa).
- `poolPerLeader('Red')` non contiene carte di altri colori.
- `poolPerLeader('Red')` **contiene una carta seminata con `color = null` e `specifiedCost = ['R']`** — e la prova che il Task 1 arriva fin qui.
- `poolPerLeader('ALL')` contiene carte di **tutti** i colori.
- Il pool non contiene Leader ne Segnalini Energia.
- Una carta senza faccia (come FP-022) non compare in nessun pool.

- [x] **Step 2: Verificare che falliscano**

Run: `npx vitest run tests/queries/mazzo.test.ts` → FAIL.

- [x] **Step 3: Scrivere le query**

```ts
import { prisma } from '@/lib/prisma'
import { coloreDiFaccia } from '@/lib/colore'
import type { CartaPool } from '@/lib/mazzo'

// Il costruttore lavora su CARTE, non su stampe: il limite di 4 e per numero
// di carta, e le art alternative non cambiano nulla nel mazzo. Si prende la
// stampa base (`variant = ''`) come immagine.
const SELECT = {
  cardNo: true,
  faces: {
    where: { side: 'FRONT' as const },
    select: { name: true, color: true, specifiedCost: true, cost: true, power: true, skills: true },
  },
  images: { where: { side: 'FRONT' as const, variant: '' }, select: { localPath: true } },
}

const RIGA_ILLIMITATA = 'include as many copies of this card'

function aCartaPool(c: { cardNo: string; faces: { name: string; color: string | null; specifiedCost: string[]; skills: string[] }[]; images: { localPath: string | null }[] }) {
  const f = c.faces[0]
  if (!f) return null // FP-022/023: il sito non pubblica la scheda
  const skills = f.skills.join(' ')
  return {
    cardNo: c.cardNo,
    nome: f.name,
    colore: coloreDiFaccia(f),
    copieIllimitate: skills.includes(RIGA_ILLIMITATA),
    dragonBall: skills.includes('[Dragon Ball]'),
    immagine: c.images[0]?.localPath ?? null,
  }
}
```

```ts
export async function poolPerLeader(coloreLeader: string | null) {
  const ammessi = new Set(coloriAmmessi(coloreLeader))
  const carte = await prisma.card.findMany({
    where: { cardType: { in: ['BATTLE', 'EXTRA'] } },
    select: SELECT,
    orderBy: { cardNo: 'asc' },
  })
  // Il filtro non puo stare nella `where` di Prisma: per 7 carte il colore non
  // e nel database, si ricava dal costo specificato.
  return carte.map(aCartaPool).filter((c) => c !== null && c.colore !== null && ammessi.has(c.colore))
}
```

`listaLeader()` legge `cardType: 'LEADER'` con lo stesso `SELECT`, ordinati per `cardNo`.

- [x] **Step 4: Verificare che passino**

Run: `npx vitest run tests/queries/mazzo.test.ts` → PASS.

- [x] **Step 5: Misurare il peso del pool**

```bash
npx tsx -e "(async()=>{const{poolPerLeader,listaLeader}=await import('@/lib/queries/mazzo');const{prisma}=await import('@/lib/prisma');
for(const c of ['Red','Yellow','ALL']) console.log(c, (await poolPerLeader(c)).length, 'carte,', JSON.stringify(await poolPerLeader(c)).length, 'byte');
console.log('leader', (await listaLeader()).length); await prisma.\$disconnect()})()"
```

Atteso: ~370 carte per colore, ben sotto i 400 kB; `ALL` restituisce ~1.786
carte ed e il caso pesante, da misurare esplicitamente. Se un colore singolo
superasse il mezzo megabyte, fermarsi e dirlo: la scelta «pool per colore»
andrebbe rivista prima di costruirci sopra l'interfaccia.

---

## Task 5: La sezione Decks

**Files:**
- Create: `src/app/decks/page.tsx`
- Modify: `src/components/NavBar.tsx`

- [x] **Step 1: Accendere la voce in navbar**

In `NavBar.tsx` sostituire lo `<span aria-disabled>` con un `<Link href="/decks">` che segue lo stesso schema di «Espansioni»: `aria-current` quando `percorso.startsWith('/decks')`, barra accento sotto, e togliere il commento che dichiara la voce non ancora disponibile.

- [x] **Step 2: Scrivere l'elenco**

`/decks` e un client component (legge il negozio): elenco dei mazzi con nome, Leader, conteggio `n/50`, stato legale o cosa manca (da `problemi`), piu «Nuovo mazzo» che chiama `creaMazzo` e naviga su `/decks/<id>`. Vuoto: un invito a crearne uno, non una tabella vuota.

- [x] **Step 3: Verifica eseguita**

```bash
npx tsc --noEmit && npm run lint
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/decks
```

Aprire `/decks`, creare un mazzo, ricaricare: deve esserci ancora. La voce «Decks» in navbar deve risultare accesa su `/decks` e spenta su `/espansioni/fb01`.

---

## Task 6: La scelta del Leader

**Files:**
- Create: `src/app/decks/[id]/page.tsx` (server component: carica `listaLeader()`)
- Create: `src/components/ScegliLeader.tsx`

- [x] **Step 1: Il passo 1 del layout**

Colonna destra con i 79 Leader (griglia compatta di illustrazioni, filtro per colore), colonna sinistra con il messaggio «Scegli un Leader per cominciare» e il pool spento. Scelto il Leader si chiama `salvaMazzo({ ...mazzo, leader })`.

- [x] **Step 2: Cambiare Leader dopo**

Cambiare Leader **puo invalidare le carte gia nel mazzo**. Comportamento: chiedere conferma dichiarando quante carte verrebbero rimosse, e alla conferma togliere quelle di colore non piu ammesso. Non silenziosamente, e non lasciando il mazzo illegale.

- [x] **Step 3: Verifica eseguita**

```bash
npx tsc --noEmit && npm run lint && npm test
```

Aprire un mazzo nuovo: il pool e spento e i Leader sono a destra. Sceglierne uno, ricaricare la pagina: il Leader e ancora quello.

---

## Task 7: Il costruttore

**Files:**
- Create: `src/components/Costruttore.tsx`
- Modify: `src/app/decks/[id]/page.tsx` (carica `poolPerLeader` col colore del Leader scelto)

- [x] **Step 1: Le due colonne**

Sinistra: pool del colore del Leader, con ricerca e filtri riusando `src/lib/search.ts` — non riscriverli. Destra: la lista del mazzo, righe `n× Nome`, contatore `37 / 50`, e l'elenco di `problemi` quando ce n'e.

- [x] **Step 2: Il blocco alla Hearthstone**

Ogni carta del pool chiama `puoAggiungere`. Se restituisce una stringa, il pulsante e disabilitato e **quella stringa e il `title`**: il motivo si legge, non si indovina. Cliccare aggiunge una copia e salva.

- [x] **Step 3: Verifica eseguita**

```bash
npx tsc --noEmit && npm run lint && npm test
```

A schermo, su un Leader rosso:
1. il pool non contiene carte blu, verdi, gialle o nere;
2. aggiungendo la stessa carta 4 volte, al quinto tentativo il pulsante e spento e dice perche;
3. il contatore arriva a 50 e il mazzo si dichiara legale;
4. arrivati a 60 nessuna carta si aggiunge piu;
5. ricaricando la pagina il mazzo e intatto.

---

## Task finale: Review

- [x] **Step 1: Review con Fable**

Come prescrive `CLAUDE.md`, il codice scritto passa da una review con `model: "fable"`. Chiedere in particolare di verificare **eseguendo**: che `puoAggiungere` non abbia buchi sulle due eccezioni, che il pool non lasci passare colori sbagliati, e che il negozio non perda mazzi.

- [x] **Step 2: Verifica eseguita**

```bash
npm test && npx tsc --noEmit && npm run lint
for p in decks espansioni/fb01; do curl -s -o /dev/null -w "$p %{http_code}\n" http://localhost:3000/$p; done
```
