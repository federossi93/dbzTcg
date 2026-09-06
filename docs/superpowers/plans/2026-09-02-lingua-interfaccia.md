# Piano: la lingua dell'interfaccia

> **Per chi esegue:** usare `superpowers:subagent-driven-development` o
> `superpowers:executing-plans`. I passi hanno caselle `- [ ]` da spuntare.

**Obiettivo:** il selettore IT/ENG cambia tutti i testi dell'applicazione, non
solo quelli delle carte, e lo fa in modo che dimenticare una traduzione non
compili.

**Architettura:** la lingua viaggia in un cookie letto dal layout server e
distribuita ai client component da un Context. Le stringhe stanno in due
dizionari, `it.ts` (fonte di verità, detta il tipo) e `en.ts` (tipato
`typeof it`). La logica di gioco restituisce motivi strutturati invece di frasi.

**Tecnologie:** Next.js 16 App Router, React 19 Context, TypeScript strict,
Vitest.

**Spec:** `docs/superpowers/specs/2026-09-02-lingua-interfaccia-design.md`

## Vincoli globali

- **Il progetto non è un repository git.** Scelta esplicita dell'utente. Ogni
  task si chiude con una verifica **eseguita**, non con un commit. Non eseguire
  `git init`.
- **Nei test non incollare il testo integrale delle skill delle carte**
  (materiale protetto di Bandai): asserire su prefissi, lunghezze e conteggi.
- Prisma resta bloccato a `7.10.0`.
- `AGENTS.md` viene rigenerato da `next dev`: non è il posto dove scrivere regole.
- Il cookie si chiama `dbztcg_lingua` — **senza `:`**, che non è un token valido
  per un nome di cookie — e si scrive sempre con `path=/`.
- **Niente `as const` su `it`**: restringerebbe le stringhe ai loro letterali e
  obbligherebbe `en.ts` a ripetere le frasi italiane alla lettera.
- Restano in inglese ovunque: nomi delle carte, nomi delle espansioni, seriali, i
  nomi dei colori e i tipi di carta di `src/lib/etichette.ts`, il nome
  predefinito `'Mazzo senza nome'` (è dato, finisce in `localStorage`) e la
  pagina 404 di `notFound()`.

## Struttura dei file

| File | Responsabilità |
|---|---|
| `src/lib/testi/it.ts` | Le stringhe italiane. Fonte di verità, esporta il tipo `Testi`. |
| `src/lib/testi/en.ts` | Le stringhe inglesi, tipate `Testi`. |
| `src/lib/testi/server.ts` | `linguaDaCookie()` e `testiServer()` per i server component. |
| `src/lib/lingua.tsx` | Riscritto (e rinominato, perché contiene JSX): Context + `useState`, `useLingua()`, `useTesti()`, `useImpostaLingua()`. Sparisce `useSyncExternalStore`. |
| `src/lib/mazzo.ts` | Modificato: `Motivo` e `Problema` al posto delle frasi. |
| `tests/lib/testi.test.ts` | Il test che confronta i due dizionari. |

---

## Task 1: I motivi al posto delle frasi

**Files:**
- Modify: `src/lib/mazzo.ts`
- Modify: `tests/lib/mazzo.test.ts`

**Interfaces:**
- Produce: `type Motivo`, `type Problema`; `puoAggiungere(): true | Motivo`;
  `problemi(): Problema[]`. Li consumano il dizionario (Task 2) e i mazzi (Task 5).

- [x] **Step 1: Scrivere i test aggiornati**

In `tests/lib/mazzo.test.ts` i sei punti che asseriscono su una frase italiana
diventano asserzioni sulla regola. Esempio del punto principale:

```ts
test('la quinta copia della stessa carta è bloccata', () => {
  expect(puoAggiungere(mazzo({ 'FB01-020': 3 }), carta('FB01-020'), 'Red', new Map())).toBe(true)
  expect(puoAggiungere(mazzo({ 'FB01-020': 4 }), carta('FB01-020'), 'Red', new Map())).toEqual({
    regola: 'copie',
    max: 4,
    cardNo: 'FB01-020',
  })
})
```

E per `problemi`:

```ts
test('un mazzo incompleto elenca cosa manca', () => {
  expect(problemi(mazzo({}, ''))).toEqual([
    { regola: 'serveLeader' },
    { regola: 'minime', min: 50, n: 0 },
  ])
})
```

Aggiungere un test nuovo che è la ragione di tutto il rifacimento:

```ts
/**
 * La logica di gioco non deve più possedere la copia: se una regola tornasse a
 * restituire una frase, questo test la coglie senza dipendere da quale frase.
 */
test('nessuna regola restituisce testo', () => {
  const esiti = [
    puoAggiungere(mazzo({ 'FB01-020': 4 }), carta('FB01-020'), 'Red', new Map()),
    puoAggiungere(mazzo({}), carta('FB01-020', { colore: 'Blue' }), 'Red', new Map()),
    ...problemi(mazzo({}, '')),
  ]
  for (const e of esiti) expect(typeof e).not.toBe('string')
})
```

- [x] **Step 2: Eseguire i test e vederli fallire**

```bash
npm test -- mazzo
```

Atteso: falliscono con `expected 'già 4 copie di FB01-020, il massimo consentito' to equal { regola: 'copie', … }`.

- [x] **Step 3: Cambiare `src/lib/mazzo.ts`**

```ts
export type Motivo =
  | { regola: 'mazzoPieno'; max: number }
  | { regola: 'colore'; colore: string | null }
  | { regola: 'dragonBall'; max: number }
  | { regola: 'copie'; max: number; cardNo: string }

export type Problema =
  | { regola: 'serveLeader' }
  | { regola: 'minime'; min: number; n: number }
  | { regola: 'massime'; max: number; n: number }

export function puoAggiungere(
  m: Mazzo,
  c: CartaPool,
  coloreLeader: string | null,
  pool: Map<string, CartaPool>,
): true | Motivo {
  if (totaleCarte(m) >= MAX_CARTE) return { regola: 'mazzoPieno', max: MAX_CARTE }
  const ammessi = coloriAmmessi(coloreLeader)
  if (!c.colore || !ammessi.includes(c.colore)) return { regola: 'colore', colore: c.colore }
  if (c.dragonBall) {
    if (totaleDragonBall(m, pool) >= MAX_DRAGON_BALL) return { regola: 'dragonBall', max: MAX_DRAGON_BALL }
    return true
  }
  if (c.copieIllimitate) return true
  if ((m.carte[c.cardNo] ?? 0) >= MAX_COPIE) return { regola: 'copie', max: MAX_COPIE, cardNo: c.cardNo }
  return true
}

export function problemi(m: Mazzo): Problema[] {
  const out: Problema[] = []
  if (!m.leader) out.push({ regola: 'serveLeader' })
  const n = totaleCarte(m)
  if (n < MIN_CARTE) out.push({ regola: 'minime', min: MIN_CARTE, n })
  if (n > MAX_CARTE) out.push({ regola: 'massime', max: MAX_CARTE, n })
  return out
}
```

Il resto del file — costanti, `coloriAmmessi`, `totaleCarte`, `totaleDragonBall` —
non cambia.

- [x] **Step 4: Verifica eseguita**

```bash
npm test -- mazzo && npx tsc --noEmit
```

I test di `mazzo` passano. `tsc` fallirà nei tre punti che rendono i motivi
(`PoolCarte.tsx`, `Costruttore.tsx`, `decks/page.tsx`): è atteso e li sistema il
Task 5. Annotare i file segnalati e proseguire.

---

## Task 2: I due dizionari

**Files:**
- Create: `src/lib/testi/it.ts`
- Create: `src/lib/testi/en.ts`
- Test: `tests/lib/testi.test.ts`

**Interfaces:**
- Consuma: `Motivo` e `Problema` da Task 1 — le due funzioni di `regole` li
  importano, ed è la ragione per cui quel task viene prima.
- Produce: `it`, `en`, `type Testi = typeof it`. Ogni task successivo consuma
  queste chiavi e nessun'altra.

- [x] **Step 1: Scrivere `src/lib/testi/it.ts`**

```ts
import type { Motivo, Problema } from '@/lib/mazzo'

/**
 * Le stringhe dell'interfaccia. Questo file è la fonte di verità: il suo tipo
 * è il contratto che `en.ts` deve rispettare, quindi una chiave aggiunta qui e
 * dimenticata là non compila.
 *
 * Niente `as const`: restringerebbe ogni stringa al proprio letterale e
 * l'inglese dovrebbe ripetere le frasi italiane alla lettera.
 *
 * L'interpolazione si fa con funzioni e non con segnaposto in stringa: sono
 * già tipate, non serve un motore di sostituzione, e l'ordine delle parti può
 * cambiare da una lingua all'altra.
 */
export const it = {
  codice: 'it',
  locale: 'it-IT',

  meta: {
    titolo: 'dbzTcg — Catalogo carte Fusion World',
    descrizione: 'Catalogo delle carte del Dragon Ball Super Card Game Fusion World',
  },

  nav: {
    sezioni: 'Sezioni',
    espansioni: 'Espansioni',
    decks: 'Decks',
    lingua: 'Lingua',
  },

  catalogo: {
    occhiello: 'Catalogo carte',
    conteggio: (carte: number, stampe: number) => `${carte} carte · ${stampe} stampe`,
    espansione: 'Espansione',
    cerca: 'Cerca per nome o seriale (es. FB01-001)',
    cercaAria: 'Cerca carte per nome o seriale',
    risultati: (visibili: number, totale: number) => `${visibili} su ${totale}`,
    azzera: (attivi: number) => `Azzera filtri (${attivi})`,
    gruppoColore: 'Colore',
    gruppoTipo: 'Tipo',
    gruppoCosto: 'Costo',
    vuotoNonEnumerabile:
      'Il sito ufficiale non permette di elencare le carte di questa espansione: il catalogo non può includerle.',
    vuotoEspansione: 'Nessuna carta in questa espansione.',
    vuotoRicerca: (query: string) => `Nessuna carta corrisponde a «${query}» con questi filtri.`,
    vuotoFiltri: 'Nessuna carta corrisponde a questi filtri.',
  },

  carta: {
    segnaPosseduta: 'Segna come posseduta',
    nellaCollezione: 'Nella collezione',
    togliDallaCollezione: 'Togliere dalla collezione',
    segnaPossedutaAria: 'Segnare come posseduta',
    dettagli: 'Dettagli',
    dettagliDi: (cardNo: string) => `Dettagli di ${cardNo}`,
    cardmarket: 'Cerca su Cardmarket',
    cardmarketDi: (cardNo: string) => `Cerca ${cardNo} su Cardmarket`,
    chiudi: 'Chiudi',
    giraAria: (awakened: boolean) => (awakened ? 'Mostra il lato normale' : 'Mostra il lato Awakened'),
    giraTitolo: (awakened: boolean) => (awakened ? 'Gira: lato normale' : 'Gira: lato Awakened'),
    statistiche: 'Statistiche',
    tipo: 'Tipo',
    colore: 'Colore',
    costo: 'Costo',
    potenza: 'Potenza',
    potenzaCombo: 'Potenza combo',
    tratti: 'Tratti',
    abilita: 'Abilità',
    ottenutaDa: 'Si ottiene da',
    nonTradotta: 'Nessuna traduzione italiana per questa riga',
  },

  decks: {
    occhiello: 'I tuoi mazzi',
    titolo: 'Decks',
    nuovo: 'Nuovo mazzo',
    vuoto: 'Non hai ancora nessun mazzo. Creane uno: si comincia scegliendo un Leader.',
    senzaLeader: 'nessun Leader',
    legale: 'Legale',
    elimina: (nome: string) => `Elimina ${nome}`,
    confermaElimina: (nome: string) => `Elimino «${nome}»? Non si torna indietro.`,
  },

  costruttore: {
    perduto: 'Questo mazzo non esiste più, oppure è stato creato in un altro browser.',
    nomeMazzo: 'Nome del mazzo',
    invito: 'Scegli un Leader per cominciare. Da quel momento vedrai qui solo le carte che può giocare.',
    leader: 'Leader',
    mazzo: 'Mazzo',
    cambia: 'Cambia',
    annulla: 'Annulla',
    attesaPool: 'Aspetta: sto controllando quali carte resterebbero giocabili.',
    confermaCambio: (nome: string, perse: number) =>
      `${nome} non può giocare ${perse} carte già nel mazzo. Le tolgo?`,
    ancoraNessuna: 'Ancora nessuna carta.',
    togliCopia: (cardNo: string) => `Togli una copia di ${cardNo}`,
    mazzoLegale: (max: number) => `Mazzo legale · massimo ${max} carte`,
    carico: 'Carico le carte che il tuo Leader può giocare…',
    errorePool: 'Non sono riuscito a caricare le carte del tuo Leader. Ricarica la pagina per riprovare.',
    cercaPool: 'Cerca per nome o seriale',
    cercaPoolAria: 'Cerca nel pool',
    giocabili: (n: number) => `${n} carte giocabili`,
    alMassimo: ' · al massimo',
    aggiungi: (nome: string) => `Aggiungi ${nome}`,
  },

  /**
   * L'unico posto in cui un motivo di rifiuto diventa una frase. I punti che
   * ne hanno bisogno sono tre — il pulsante del pool, l'elenco delle mancanze,
   * la riga di stato in /decks — e devono chiamare questa, non riscriverne
   * ciascuno una copia destinata a divergere.
   */
  regole: {
    motivo: (m: Motivo) => {
      switch (m.regola) {
        case 'mazzoPieno':
          return `il mazzo ha già ${m.max} carte, il massimo consentito`
        case 'colore':
          return `il tuo Leader non è ${m.colore ?? 'di questo colore'}`
        case 'dragonBall':
          return `già ${m.max} carte [Dragon Ball], il massimo consentito`
        case 'copie':
          return `già ${m.max} copie di ${m.cardNo}, il massimo consentito`
      }
    },
    problema: (p: Problema) => {
      switch (p.regola) {
        case 'serveLeader':
          return 'serve un Leader'
        case 'minime':
          return `servono almeno ${p.min} carte, ne hai ${p.n}`
        case 'massime':
          return `al massimo ${p.max} carte, ne hai ${p.n}`
      }
    },
  },
}

export type Testi = typeof it
```

- [x] **Step 2: Scrivere `src/lib/testi/en.ts`**

```ts
import type { Motivo, Problema } from '@/lib/mazzo'
import type { Testi } from './it'

/**
 * L'inglese. Il tipo viene dall'italiano: una chiave che manca, una funzione
 * scambiata per una stringa o un parametro in più non compilano.
 *
 * I parametri non sono annotati di proposito — TypeScript li deduce dal tipo
 * contestuale — tranne dove il tipo dell'unione serve al `switch`.
 */
export const en: Testi = {
  codice: 'en',
  locale: 'en-US',

  meta: {
    titolo: 'dbzTcg — Fusion World card catalogue',
    descrizione: 'A catalogue of the Dragon Ball Super Card Game Fusion World cards',
  },

  nav: {
    sezioni: 'Sections',
    espansioni: 'Sets',
    decks: 'Decks',
    lingua: 'Language',
  },

  catalogo: {
    occhiello: 'Card catalogue',
    conteggio: (carte, stampe) => `${carte} cards · ${stampe} printings`,
    espansione: 'Set',
    cerca: 'Search by name or number (e.g. FB01-001)',
    cercaAria: 'Search cards by name or number',
    risultati: (visibili, totale) => `${visibili} of ${totale}`,
    azzera: (attivi) => `Clear filters (${attivi})`,
    gruppoColore: 'Color',
    gruppoTipo: 'Type',
    gruppoCosto: 'Cost',
    vuotoNonEnumerabile:
      'The official site does not allow listing the cards in this set, so the catalogue cannot include them.',
    vuotoEspansione: 'No cards in this set.',
    vuotoRicerca: (query) => `No card matches “${query}” with these filters.`,
    vuotoFiltri: 'No card matches these filters.',
  },

  carta: {
    segnaPosseduta: 'Mark as owned',
    nellaCollezione: 'In your collection',
    togliDallaCollezione: 'Remove from collection',
    segnaPossedutaAria: 'Mark as owned',
    dettagli: 'Details',
    dettagliDi: (cardNo) => `Details for ${cardNo}`,
    cardmarket: 'Find on Cardmarket',
    cardmarketDi: (cardNo) => `Find ${cardNo} on Cardmarket`,
    chiudi: 'Close',
    giraAria: (awakened) => (awakened ? 'Show the normal side' : 'Show the Awakened side'),
    giraTitolo: (awakened) => (awakened ? 'Flip: normal side' : 'Flip: Awakened side'),
    statistiche: 'Stats',
    tipo: 'Type',
    colore: 'Color',
    costo: 'Cost',
    potenza: 'Power',
    potenzaCombo: 'Combo power',
    tratti: 'Traits',
    abilita: 'Skills',
    ottenutaDa: 'Obtained from',
    nonTradotta: 'No Italian translation for this line',
  },

  decks: {
    occhiello: 'Your decks',
    titolo: 'Decks',
    nuovo: 'New deck',
    vuoto: 'You have no decks yet. Create one: it starts with choosing a Leader.',
    senzaLeader: 'no Leader',
    legale: 'Legal',
    elimina: (nome) => `Delete ${nome}`,
    confermaElimina: (nome) => `Delete “${nome}”? This cannot be undone.`,
  },

  costruttore: {
    perduto: 'This deck is gone, or it was created in another browser.',
    nomeMazzo: 'Deck name',
    invito: 'Choose a Leader to begin. From then on you will only see the cards it can play.',
    leader: 'Leader',
    mazzo: 'Deck',
    cambia: 'Change',
    annulla: 'Cancel',
    attesaPool: 'Hold on: checking which cards would still be playable.',
    confermaCambio: (nome, perse) => `${nome} cannot play ${perse} cards already in the deck. Remove them?`,
    ancoraNessuna: 'No cards yet.',
    togliCopia: (cardNo) => `Remove one copy of ${cardNo}`,
    mazzoLegale: (max) => `Legal deck · ${max} cards maximum`,
    carico: 'Loading the cards your Leader can play…',
    errorePool: 'I could not load your Leader’s cards. Reload the page to try again.',
    cercaPool: 'Search by name or number',
    cercaPoolAria: 'Search the card pool',
    giocabili: (n) => `${n} playable cards`,
    alMassimo: ' · at maximum',
    aggiungi: (nome) => `Add ${nome}`,
  },

  regole: {
    motivo: (m: Motivo) => {
      switch (m.regola) {
        case 'mazzoPieno':
          return `the deck already has ${m.max} cards, the maximum allowed`
        case 'colore':
          return `your Leader is not ${m.colore ?? 'this color'}`
        case 'dragonBall':
          return `already ${m.max} [Dragon Ball] cards, the maximum allowed`
        case 'copie':
          return `already ${m.max} copies of ${m.cardNo}, the maximum allowed`
      }
    },
    problema: (p: Problema) => {
      switch (p.regola) {
        case 'serveLeader':
          return 'a Leader is required'
        case 'minime':
          return `at least ${p.min} cards are required, you have ${p.n}`
        case 'massime':
          return `at most ${p.max} cards, you have ${p.n}`
      }
    },
  },
}
```

- [x] **Step 3: Scrivere il test che fa fallire un dizionario sbilanciato**

`tests/lib/testi.test.ts`:

```ts
import { expect, test } from 'vitest'
import { it as testiIt } from '@/lib/testi/it'
import { en } from '@/lib/testi/en'

type Nodo = Record<string, unknown>

/** Percorre i due dizionari in parallelo restituendo `area.chiave`. */
function chiavi(o: Nodo, prefisso = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) => {
    const percorso = prefisso ? `${prefisso}.${k}` : k
    return v && typeof v === 'object' ? chiavi(v as Nodo, percorso) : [percorso]
  })
}

function valore(o: Nodo, percorso: string): unknown {
  return percorso.split('.').reduce<unknown>((acc, k) => (acc as Nodo)[k], o)
}

/**
 * `tsc` copre già le chiavi mancanti, ma non vede una stringa vuota né una
 * funzione inglese che ignora un parametro. Questo test sì.
 */
test('i due dizionari hanno la stessa forma', () => {
  expect(chiavi(en)).toEqual(chiavi(testiIt))
})

test('nessuna stringa è vuota', () => {
  for (const dizionario of [testiIt, en]) {
    for (const percorso of chiavi(dizionario)) {
      const v = valore(dizionario, percorso)
      if (typeof v === 'string') expect(v.trim(), percorso).not.toBe('')
    }
  }
})

/**
 * TypeScript accetta in `en.ts` una funzione con MENO parametri di quella
 * italiana: è la regola standard sulle firme. Un'arità minore è però
 * legittima quando la frase inglese non usa davvero quel valore, quindi si
 * controlla `<=` e si vieta solo il caso impossibile.
 */
test('nessuna funzione inglese chiede più argomenti di quella italiana', () => {
  for (const percorso of chiavi(testiIt)) {
    const a = valore(testiIt, percorso)
    const b = valore(en, percorso)
    if (typeof a === 'function') {
      expect(typeof b, percorso).toBe('function')
      expect((b as (...x: unknown[]) => unknown).length, percorso).toBeLessThanOrEqual(
        (a as (...x: unknown[]) => unknown).length,
      )
    }
  }
})

/**
 * La rete che prende quello che nessun altro controllo vede: una stringa
 * copiata dall'italiano e mai tradotta. Sono parole che in inglese non
 * compaiono mai, nemmeno dentro un nome proprio di Bandai.
 */
const SPIA = /\b(carte|carta|mazzo|già|nessun|nessuna|questi|questa|della|dello|perché|tuo|serve|almeno)\b/i

test('in inglese non resta testo italiano', () => {
  for (const percorso of chiavi(en)) {
    const v = valore(en, percorso)
    if (typeof v === 'string') expect(SPIA.test(v), `${percorso}: «${v}»`).toBe(false)
  }
})
```

- [x] **Step 4: Verifica eseguita**

```bash
npx tsc --noEmit && npm test -- testi
```

Attesa: i quattro test passano. Poi, per provare che la rete tiene, cancellare
temporaneamente una chiave da `en.ts` e verificare che `tsc` fallisca; rimetterla.

---

## Task 3: Il contesto della lingua

**Files:**
- Modify: `src/lib/lingua.ts` (riscritto)
- Create: `src/lib/testi/server.ts`
- Modify: `src/app/layout.tsx`
- Modify: `src/components/NavBar.tsx`

**Interfaces:**
- Consuma: `it`, `en`, `Testi` da Task 2.
- Produce: `<ProvvistaLingua lingua>`, `useLingua(): Lingua`, `useTesti(): Testi`,
  `impostaLingua(l: Lingua)`, e lato server `linguaDaCookie()`, `testiServer()`.

- [x] **Step 1: Riscrivere `src/lib/lingua.ts`**

Sostituire **tutto** il contenuto attuale. `useSyncExternalStore` sparisce: il
motivo sta nella spec — durante l'SSR un client component usa
`getServerSnapshot`, che il cookie della richiesta non può leggerlo, e il primo
paint verrebbe bilingue.

```ts
'use client'

import { useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { en } from '@/lib/testi/en'
import { it, type Testi } from '@/lib/testi/it'

export type Lingua = 'it' | 'en'

export const COOKIE_LINGUA = 'dbztcg_lingua'

type Valore = { lingua: Lingua; testi: Testi; imposta: (l: Lingua) => void }

const Contesto = createContext<Valore | null>(null)

/**
 * La lingua arriva dal layout, che l'ha letta dal cookie: server e client
 * partono dallo stesso valore, quindi non c'è disallineamento all'idratazione
 * e nessuna pagina bilingue.
 */
export function ProvvistaLingua({ lingua: iniziale, children }: { lingua: Lingua; children: ReactNode }) {
  const [lingua, setLingua] = useState<Lingua>(iniziale)
  const router = useRouter()

  const imposta = useCallback(
    (nuova: Lingua) => {
      setLingua(nuova)
      // `path=/` non è un dettaglio: senza, un cookie scritto su /decks non
      // sarebbe visibile su /espansioni.
      document.cookie = `${COOKIE_LINGUA}=${nuova}; path=/; max-age=31536000; SameSite=Lax`
      // I client component si sono già aggiornati con setLingua; questo serve
      // ai server component, che il cookie devono rileggerlo.
      router.refresh()
    },
    [router],
  )

  const valore = useMemo(() => ({ lingua, testi: lingua === 'en' ? en : it, imposta }), [lingua, imposta])
  return <Contesto.Provider value={valore}>{children}</Contesto.Provider>
}

function contesto(): Valore {
  const v = useContext(Contesto)
  if (!v) throw new Error('useLingua fuori da <ProvvistaLingua>')
  return v
}

export const useLingua = (): Lingua => contesto().lingua
export const useTesti = (): Testi => contesto().testi
export const useImpostaLingua = () => contesto().imposta
```

Il file diventa `.tsx` perché contiene JSX: rinominarlo in `src/lib/lingua.tsx`.
Gli import `@/lib/lingua` restano identici.

- [x] **Step 2: Il lettore lato server**

`src/lib/testi/server.ts`:

```ts
import { cookies } from 'next/headers'
import { en } from './en'
import { it, type Testi } from './it'
import { COOKIE_LINGUA, type Lingua } from '@/lib/lingua'

/**
 * `cookies()` rende dinamica la rotta che la chiama. Verificato con
 * `next build`: /decks/[id] e /espansioni/[code] erano già dinamiche, quindi
 * il costo aggiunto riguarda solo / e /decks, che non interrogano il database.
 */
export async function linguaDaCookie(): Promise<Lingua> {
  return (await cookies()).get(COOKIE_LINGUA)?.value === 'en' ? 'en' : 'it'
}

export async function testiServer(): Promise<Testi> {
  return (await linguaDaCookie()) === 'en' ? en : it
}
```

- [x] **Step 3: Il layout legge il cookie**

In `src/app/layout.tsx`: `export const metadata` statico non può leggere il
cookie, quindi diventa `generateMetadata`; il componente diventa `async`.

```ts
export async function generateMetadata(): Promise<Metadata> {
  const t = await testiServer()
  return { title: t.meta.titolo, description: t.meta.descrizione }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lingua = await linguaDaCookie()
  return (
    <html lang={lingua} className={`${barlow.variable} ${barlowCondensed.variable}`}>
      <body>
        <ProvvistaLingua lingua={lingua}>
          <NavBar />
          {children}
        </ProvvistaLingua>
      </body>
    </html>
  )
}
```

Mantenere invariata la struttura esistente del `<body>` e delle classi: cambiano
solo `lang`, l'involucro `ProvvistaLingua` e la firma async.

- [x] **Step 4: La navbar e la scheda usano il nuovo comando**

In `NavBar.tsx` e `CardDialog.tsx` sostituire `impostaLingua` importato dal
modulo con `useImpostaLingua()`. Le etichette `Italiano` e `English` restano
come sono: sono nomi propri di lingua, si scrivono nella lingua che nominano.

- [x] **Step 5: Verifica eseguita**

```bash
npx tsc --noEmit && npm run lint && npm run build
```

Il `build` è qui e non altrove perché è l'unico modo di vedere quali rotte sono
diventate dinamiche. Attesa: `/decks/[id]` e `/espansioni/[code]` già `ƒ` prima
della modifica, `/` e `/decks` che passano a `ƒ`. Se diventasse dinamica una
rotta che interroga il database, fermarsi e riferire.

Poi, con il dev server attivo: aprire `/espansioni/fb01`, cambiare lingua e
verificare in DevTools che il cookie `dbztcg_lingua` esista con `path=/`, e che
`<html lang>` cambi.

---

## Task 4: Il catalogo parla due lingue

**Files:**
- Modify: `src/components/CardBrowser.tsx`
- Modify: `src/components/CardGrid.tsx`
- Modify: `src/components/CardTile.tsx`
- Modify: `src/components/CardDialog.tsx`
- Modify: `src/components/SetSelector.tsx`
- Modify: `src/app/espansioni/[code]/page.tsx`

**Interfaces:** consuma `useTesti()` (Task 3) e `testiServer()` per la pagina.

- [x] **Step 1: I cinque componenti client**

In ciascuno, `const t = useTesti()` e sostituzione delle stringhe. Le
corrispondenze, per non doverle cercare:

| Dove | Era | Diventa |
|---|---|---|
| `CardBrowser` placeholder | `Cerca per nome o seriale (es. FB01-001)` | `t.catalogo.cerca` |
| `CardBrowser` aria-label | `Cerca carte per nome o seriale` | `t.catalogo.cercaAria` |
| `CardBrowser` | `{visibili.length} su {printings.length}` | `t.catalogo.risultati(visibili.length, printings.length)` |
| `CardBrowser` | `Azzera filtri ({attivi})` | `t.catalogo.azzera(attivi)` |
| `CardBrowser` gruppi | `Colore` / `Tipo` / `Costo` | `t.catalogo.gruppoColore` / `gruppoTipo` / `gruppoCosto` |
| `CardGrid` | i 4 messaggi di vuoto | `t.catalogo.vuotoNonEnumerabile` / `vuotoEspansione` / `vuotoRicerca(query.trim())` / `vuotoFiltri` |
| `CardTile` | possesso, dettagli, Cardmarket | `t.carta.*` |
| `CardDialog` | 18 stringhe | `t.carta.*` |
| `CardDialog` | `toLocaleString('it-IT')` ×2 | `toLocaleString(t.locale)` |
| `SetSelector` | `Espansione` ×2 | `t.catalogo.espansione` |

`CardGrid` non ha la direttiva `'use client'` ma è importato da `CardBrowser`,
che ce l'ha: fa già parte del bundle client, quindi `useTesti()` vi funziona
senza aggiungere la direttiva.

- [x] **Step 2: La pagina delle espansioni, che è server**

```ts
const t = await testiServer()
// …
<span className="…">{t.catalogo.occhiello}</span>
// …
{t.catalogo.conteggio(carteUniche, set.printings.length)}
```

- [x] **Step 3: Verifica eseguita**

```bash
npx tsc --noEmit && npm run lint
grep -rnE "'(Cerca|Colore|Tipo|Costo|Nessuna|Dettagli|Chiudi|Statistiche|Tratti|Abilità)" src/components/Card*.tsx src/components/SetSelector.tsx
```

La `grep` non deve trovare niente: se trova, una stringa è rimasta cablata.

A schermo, su `/espansioni/fb01`: aprire una scheda carta, cambiare lingua dal
comando dentro la scheda e verificare che etichette e sezioni cambino
**all'istante**, senza chiudere la modale.

---

## Task 5: I mazzi parlano due lingue

**Files:**
- Modify: `src/app/decks/page.tsx`
- Modify: `src/components/Costruttore.tsx`
- Modify: `src/components/PoolCarte.tsx`
- Modify: `src/components/ScegliLeader.tsx`

**Interfaces:** consuma `useTesti()` (Task 3) e `Motivo`/`Problema` (Task 3).

- [x] **Step 1: Rendere i motivi in un posto solo**

I tre punti che il Task 1 ha rotto usano tutti la stessa funzione:

```tsx
// PoolCarte: l'esito è true oppure un Motivo
const esito = puoAggiungere(mazzo, c, coloreLeader, perNumero)
// …
title={esito === true ? t.costruttore.aggiungi(c.nome) : t.regole.motivo(esito)}
```

```tsx
// Costruttore, ListaMazzo: `key` non può più essere la stringa
{mancanze.map((p) => (
  <li key={p.regola}>{t.regole.problema(p)}</li>
))}
```

```tsx
// decks/page
{mancanze.length === 0 ? t.decks.legale : t.regole.problema(mancanze[0]!)}
```

- [x] **Step 2: Far derivare «· al massimo» dall'esito**

`PoolCarte` calcola oggi l'etichetta duplicando la regola:

```tsx
{quante >= MAX_COPIE && !c.copieIllimitate && !c.dragonBall ? ' · al massimo' : ''}
```

Diventa una conseguenza di ciò che `puoAggiungere` ha già deciso, così la regola
vive in un posto solo:

```tsx
{esito !== true && esito.regola === 'copie' ? t.costruttore.alMassimo : ''}
```

Togliere l'import di `MAX_COPIE` da `PoolCarte` se non serve più.

- [x] **Step 3: Le altre stringhe**

| Dove | Era | Diventa |
|---|---|---|
| `decks/page` | `I tuoi mazzi` / `Decks` / `Nuovo mazzo` | `t.decks.occhiello` / `titolo` / `nuovo` |
| `decks/page` | il messaggio di elenco vuoto | `t.decks.vuoto` |
| `decks/page` | `nessun Leader` | `t.decks.senzaLeader` |
| `decks/page` | `confirm(…)` e aria-label | `t.decks.confermaElimina(m.nome)` / `t.decks.elimina(m.nome)` |
| `Costruttore` | 11 stringhe | `t.costruttore.*` |
| `PoolCarte` | caricamento, errore, ricerca, conteggio | `t.costruttore.*` |
| `ScegliLeader` | `Leader` / `Annulla` | `t.costruttore.leader` / `annulla` |

`creaMazzo('Mazzo senza nome')` **non si tocca**: è il nome del mazzo, cioè un
dato salvato in `localStorage`, non una scritta dell'interfaccia.

- [x] **Step 4: Verifica eseguita**

```bash
npx tsc --noEmit && npm run lint && npm test
```

A schermo: creare un mazzo, aggiungere quattro copie della stessa carta e
verificare che al quinto tentativo il `title` del pulsante spento sia in italiano
in IT e in inglese in ENG. Cambiare lingua a mazzo aperto: il contatore, i
problemi e il motivo devono cambiare senza ricaricare né perdere il pool.

---

## Task 6: La verifica di tutta l'applicazione

**Files:**
- Create: uno script usa e getta nello scratchpad, non nel progetto.

- [x] **Step 1: Il controllo a schermo nelle due lingue**

Con `chrome-headless-shell` sul CDP e gli helper già presenti nello scratchpad
(`cdp.mjs`), per ciascuna delle due lingue impostare il cookie
(`document.cookie = 'dbztcg_lingua=en; path=/'`), visitare `/decks`,
`/decks/<id>` di un mazzo con un Leader e qualche carta, e `/espansioni/fb01`, e
per ognuna verificare:

- `document.documentElement.lang` è quello atteso;
- il testo visibile non contiene nessuna delle parole spia dell'altra lingua
  (le stesse del test sui dizionari);
- aprendo una scheda carta, le etichette delle sezioni sono nella lingua giusta.

- [x] **Step 2: Verifica eseguita**

```bash
npm test && npx tsc --noEmit && npm run lint
for p in decks espansioni/fb01; do curl -s -o /dev/null -w "$p %{http_code}\n" http://localhost:3000/$p; done
```

Riportare, per ciascuna delle sei combinazioni pagina×lingua, l'esito del
controllo: quali parole spia sono state cercate e quante ne sono state trovate.

---

## Task finale: Review

- [x] **Step 1: Review con Fable**

Come prescrive `CLAUDE.md`, il codice passa da una review con `model: "fable"`.
Chiedere in particolare di verificare **eseguendo**:

- che non esista più nessuna stringa dell'interfaccia cablata in un componente
  (compresi `aria-label`, `title`, `placeholder` e il testo dei `confirm()`);
- che con cookie `en` nessuna pagina renda un primo paint bilingue — da provare
  con JavaScript disabilitato o guardando l'HTML servito da `curl`, non solo la
  pagina idratata;
- che `router.refresh()` al cambio lingua non perda il pool né il mazzo;
- che i tre punti che rendono i `Motivo` chiamino tutti `t.regole.motivo` e
  nessuno riscriva la regola.

- [x] **Step 2: Verifica eseguita**

```bash
npm test && npx tsc --noEmit && npm run lint && npm run build
```
