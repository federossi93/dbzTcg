# Piano: il catalogo completo

> **Per chi esegue:** usare `superpowers:subagent-driven-development` o
> `superpowers:executing-plans`. I passi hanno caselle `- [ ]` da spuntare.

**Obiettivo:** il riepilogo del mazzo conta i combo; la griglia delle
espansioni viaggia senza i testi delle abilità e la scheda se li fa dare da
`/api/carta`; il selettore offre «Tutte le espansioni» con ricerca e filtri su
tutto il catalogo; la collezione si conta e si filtra; si filtra per tratto,
rarità e testo delle abilità.

**Architettura:** `getSetWithCards` si fa magro e condivide la costruzione con
un nuovo `catalogoCompleto`; la scheda di dettaglio riusa `chiedi()`
dell'anteprima su un `/api/carta` esteso; l'intestazione dell'espansione passa
a `CardBrowser`, che possiede le stampe e la collezione; la ricerca nel testo
sta sul server, in un indice in memoria nelle due lingue.

**Tecnologie:** Next.js 16 App Router, Prisma 7.10.0 su Postgres 17,
TypeScript strict, Vitest, chrome-headless-shell via CDP.

**Spec:** `docs/superpowers/specs/2026-09-03-catalogo-completo-design.md`

## Vincoli globali

- **Il progetto non è un repository git.** Scelta esplicita dell'utente. Ogni
  task si chiude con una verifica **eseguita**, non con un commit. Non
  eseguire `git init`.
- **Nei test non incollare il testo integrale delle skill delle carte**
  (materiale protetto di Bandai): asserire su righe inventate brevi, prefissi,
  lunghezze e conteggi. I test girano sul database dedicato `dbztcg_test`
  (rete di sicurezza in `tests/helpers/db.ts`).
- Prisma resta bloccato a `7.10.0`.
- `AGENTS.md` viene rigenerato da `next dev`: non è il posto dove scrivere
  regole.
- **Ogni stringa nuova va in `src/lib/testi/it.ts` E in `src/lib/testi/en.ts`**:
  `en` è tipato `typeof it`, una chiave dimenticata non compila. Niente
  `as const` su `it`.
- Restano in inglese ovunque: nomi delle carte e delle espansioni, seriali,
  colori, tipi di carta (`src/lib/etichette.ts`) **e i nomi dei tratti**, che
  sono di Bandai.
- La verifica a schermo si fa con chrome-headless-shell via CDP: nello
  scratchpad c'è `cdp.mjs` (vai/js/send/attendi/attesa/foto/chiudi) e molti
  script d'esempio. **Le attese sono condizionali (`attendi`), mai a tempo
  fisso.** Il dev server gira su `http://localhost:3000`.
- Si riusa, non si riscrive: `filtra`/`suggerimenti`/`normalizza` di
  `src/lib/search.ts` restano il motore dei filtri client (si estendono);
  `Tendina` è la tendina; `chiedi()` di `AnteprimaCarta` è la cache delle
  schede; `filtraPool`/`ordinaPool` di `src/lib/pool.ts` non c'entrano con
  questo lavoro e non si toccano.

## Struttura dei file

| File | Responsabilità |
|---|---|
| `src/lib/queries/mazzo.ts` | Modificato: `potenzaCombo` in `CartaDelPool`. |
| `src/lib/statistiche.ts` | Modificato: `Riassunto` con `combo` per livello. |
| `src/components/Costruttore.tsx` | Modificato: il riepilogo mostra i combo. |
| `src/lib/queries/cards.ts` | Modificato: payload magro, `SELECT_STAMPA`/`assembla` condivisi, `catalogoCompleto()`. |
| `src/lib/queries/carta.ts` | Modificato: scheda estesa (rarità, combo, costo specificato, provenienza). |
| `src/components/CardDialog.tsx` | Modificato: la scheda arriva da `chiedi()`; tratti cliccabili. |
| `src/app/espansioni/[code]/page.tsx` | Modificato: ramo `tutte`, `?q=`, intestazione delegata. |
| `src/components/CardBrowser.tsx` | Modificato: intestazione, conteggio collezione, filtri nuovi. |
| `src/components/CardGrid.tsx` | Modificato: link «Cerca in tutte le espansioni». |
| `src/components/SetSelector.tsx` | Modificato: voce «TUTTE» in cima. |
| `src/lib/collezione.ts` | Modificato: `useCollezione()`. |
| `src/lib/search.ts` | Modificato: `Filtri` estesi, `MIN_TESTO`. |
| `src/lib/etichette.ts` | Modificato: `RARITA` nell'ordine del gioco. |
| `src/lib/queries/ricerca.ts` | Nuovo: indice dei testi in memoria, `cercaTesto`. |
| `src/app/api/ricerca-testo/route.ts` | Nuovo: l'endpoint della ricerca nel testo. |
| `src/lib/testi/it.ts`, `src/lib/testi/en.ts` | Modificati: le stringhe nuove, sempre in coppia. |
| `tests/lib/statistiche.test.ts`, `tests/lib/search.test.ts`, `tests/queries/carta.test.ts`, `tests/queries/ricerca.test.ts` | I test. |

---

## Task 1: I combo nel riepilogo del mazzo

**Files:**
- Modify: `src/lib/queries/mazzo.ts`
- Modify: `src/lib/statistiche.ts`
- Modify: `src/components/Costruttore.tsx`
- Modify: `src/lib/testi/it.ts`, `src/lib/testi/en.ts`
- Modify: `tests/lib/statistiche.test.ts`

**Interfaces:**
- Produce: `CartaDelPool.potenzaCombo: number | null`;
  `Riassunto.combo: { potenza: number; copie: number }[]`;
  `t.costruttore.comboCarte(n: number, potenza: string): string`.
- Consuma: `riassunto` in `Costruttore` (già cablato).

- [x] **Step 1: Scrivere i test aggiornati**

In `tests/lib/statistiche.test.ts` l'helper `carta` guadagna il campo nuovo e
i `toEqual` sul riassunto la chiave `combo`:

```ts
const carta = (cardNo: string, tipo: string, costo: number | null, extra: Partial<CartaDelPool> = {}): CartaDelPool => ({
  cardNo,
  nome: cardNo,
  tipo,
  colore: 'Red',
  copieIllimitate: false,
  dragonBall: false,
  costo,
  potenza: null,
  potenzaCombo: null,
  immagine: null,
  ...extra,
})
```

Il `toEqual` esistente diventa:

```ts
expect(riassunto(mazzo({ A: 3, B: 1 }), p)).toEqual({ battle: 3, extra: 1, costoMedio: 2, combo: [] })
```

E due test nuovi:

```ts
test('il riassunto conta i combo per livello, sulle copie e non sulle voci', () => {
  const p = pool(
    carta('A', 'BATTLE', 1, { potenzaCombo: 5000 }),
    carta('B', 'BATTLE', 2, { potenzaCombo: 10000 }),
    carta('C', 'EXTRA', 1, { potenzaCombo: 10000 }),
  )

  expect(riassunto(mazzo({ A: 4, B: 2, C: 1 }), p).combo).toEqual([
    { potenza: 5000, copie: 4 },
    { potenza: 10000, copie: 3 },
  ])
})

/** 215 Battle del catalogo non hanno potenza combo: non si possono scartare
 * in difesa, quindi restano FUORI dal conteggio invece di valere zero. */
test('le carte senza potenza combo non entrano nel conteggio', () => {
  const p = pool(carta('A', 'BATTLE', 1))

  expect(riassunto(mazzo({ A: 4 }), p).combo).toEqual([])
})
```

- [x] **Step 2: Eseguire i test e vederli fallire**

```bash
npm test -- statistiche
```

Atteso: errore di tipo su `potenzaCombo` (non esiste in `CartaDelPool`) o
fallimento sui `toEqual`.

- [x] **Step 3: `potenzaCombo` nel pool**

In `src/lib/queries/mazzo.ts`, tre ritocchi coerenti:

```ts
// nel SELECT delle facce:
select: { name: true, color: true, specifiedCost: true, cost: true, power: true, comboPower: true, skills: true },

// nel tipo CartaDelPool:
export type CartaDelPool = CartaPool & {
  tipo: string
  costo: number | null
  potenza: number | null
  potenzaCombo: number | null
  immagine: string | null
}

// in Grezza, dentro faces:
faces: { name: string; color: string | null; specifiedCost: string[]; cost: number | null; power: number | null; comboPower: number | null; skills: string[] }[]

// in aCartaDelPool, accanto a `potenza`:
potenzaCombo: f.comboPower,
```

- [x] **Step 4: Il riassunto conta i combo**

In `src/lib/statistiche.ts`:

```ts
export type Riassunto = {
  battle: number
  extra: number
  costoMedio: number | null
  /** Copie per livello di potenza combo, in ordine crescente. Solo i livelli presenti nel mazzo. */
  combo: { potenza: number; copie: number }[]
}

export function riassunto(mazzo: Mazzo, pool: Pool): Riassunto {
  let battle = 0
  let extra = 0
  let somma = 0
  let conCosto = 0
  const perCombo = new Map<number, number>()

  for (const [cardNo, quante] of Object.entries(mazzo.carte)) {
    const carta = pool.get(cardNo)
    if (!carta) continue
    if (carta.tipo === 'EXTRA') extra += quante
    else battle += quante
    // Le carte senza costo pubblicato restano fuori dalla media invece di
    // valere zero, che l'abbasserebbe raccontando una cosa falsa.
    if (carta.costo !== null) {
      somma += carta.costo * quante
      conCosto += quante
    }
    // Stesso principio per i combo: una carta senza potenza combo non si
    // scarta in difesa, quindi non è un combo da zero — non è un combo.
    if (carta.potenzaCombo !== null) {
      perCombo.set(carta.potenzaCombo, (perCombo.get(carta.potenzaCombo) ?? 0) + quante)
    }
  }

  return {
    battle,
    extra,
    costoMedio: conCosto === 0 ? null : Math.round((somma / conCosto) * 10) / 10,
    combo: [...perCombo].sort((a, b) => a[0] - b[0]).map(([potenza, copie]) => ({ potenza, copie })),
  }
}
```

- [x] **Step 5: La stringa nelle due lingue**

In `src/lib/testi/it.ts`, area `costruttore`, dopo `costoMedio`:

```ts
comboCarte: (n: number, potenza: string) => `${n} combo da ${potenza}`,
```

In `src/lib/testi/en.ts`, stesso punto:

```ts
comboCarte: (n, potenza) => `${n} combos at ${potenza}`,
```

- [x] **Step 6: Il riepilogo li mostra**

In `src/components/Costruttore.tsx`, la riga del riassunto in `ListaMazzo`
(quella con `battleCarte` e `costoMedio`) guadagna la coda dei combo, dopo il
costo medio:

```tsx
<p className="mt-2 text-xs text-[var(--color-text-muted)]">
  {t.costruttore.battleCarte(conti.battle)} · {t.costruttore.extraCarte(conti.extra)}
  {conti.costoMedio !== null
    ? ` · ${t.costruttore.costoMedio(conti.costoMedio.toLocaleString(t.locale))}`
    : ''}
  {conti.combo.map((c) => ` · ${t.costruttore.comboCarte(c.copie, c.potenza.toLocaleString(t.locale))}`).join('')}
</p>
```

`toLocaleString(t.locale)` perché 5.000 e 5,000 sono la stessa potenza in due
lingue, come già per la potenza nella scheda.

- [x] **Step 7: Verifica eseguita**

```bash
npm test -- statistiche && npm test -- queries/mazzo && npx tsc --noEmit && npm run lint
```

Poi a schermo, via CDP: aprire un mazzo esistente con qualche Battle (o
crearne uno e aggiungere 4 copie di una carta con combo), `attendi` che il
riepilogo contenga la parola «combo», e verificare che in IT dica
«N combo da 5.000» e in EN «N combos at 5,000». Riportare la riga letta.

---

## Task 2: La griglia viaggia senza i testi

**Files:**
- Modify: `src/lib/queries/cards.ts`
- Modify: `src/lib/queries/carta.ts`
- Modify: `src/components/CardDialog.tsx`
- Modify: `src/lib/testi/it.ts`, `src/lib/testi/en.ts`
- Modify: `tests/queries/carta.test.ts`
- Modify: `tests/lib/search.test.ts` (solo l'helper `stampa`)

**Interfaces:**
- Produce: `Printing` magro —
  `{ card: { cardNo, rarity, cardType }, front: { name, color, cost, tratti: string[] } | null, image, isAlternate, backImage }`;
  `SELECT_STAMPA` e `assembla()` interni condivisi (li consuma il Task 3);
  `FacciaCarta` += `costoSpecificato: string[]`, `potenzaCombo: number | null`;
  `SchedaCarta` += `rarita: string | null`, `ottenutaDa: string | null`.
- Consuma: `chiedi(cardNo)` esportata da `src/components/AnteprimaCarta.tsx`
  (cache di modulo condivisa con l'anteprima — non riscriverla).

- [x] **Step 1: Estendere la scheda e il suo test**

In `tests/queries/carta.test.ts`, un test nuovo (testi inventati brevi, mai
skill reali):

```ts
test('la scheda porta rarità, potenza combo, costo specificato e provenienza', async () => {
  const set = await prisma.set.create({
    data: { code: 'FB01', name: 'Awakened Pulse', type: 'BOOSTER', officialCategoryId: 583001 },
  })
  await prisma.card.create({
    data: {
      cardNo: 'FB01-002',
      setId: set.id,
      cardType: 'BATTLE',
      rarity: 'SR',
      obtainedFrom: 'Awakened Pulse [FB01]',
      faces: {
        create: [
          { side: 'FRONT', name: 'Prova', color: 'Red', cost: 3, specifiedCost: ['-R2-'], power: 20000, comboPower: 10000, skills: ['[Auto] Riga inventata.'] },
        ],
      },
    },
  })

  const scheda = await schedaCarta('FB01-002')

  expect(scheda).toMatchObject({
    rarita: 'SR',
    potenzaCombo: 10000,
    costoSpecificato: ['-R2-'],
    ottenutaDa: 'Awakened Pulse [FB01]',
  })
})
```

Poi in `src/lib/queries/carta.ts`:

```ts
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
```

Nel `select` della query: `rarity: true, obtainedFrom: true` a livello carta e
`comboPower: true` fra i campi della faccia. In `aFaccia`, accanto agli
esistenti:

```ts
costoSpecificato: f.specifiedCost,
potenzaCombo: f.comboPower,
```

E nel `return` finale:

```ts
rarita: carta.rarity,
ottenutaDa: carta.obtainedFrom,
```

Eseguire: `npm test -- queries/carta` deve passare.

- [x] **Step 2: `getSetWithCards` si fa magro**

Riscrivere in `src/lib/queries/cards.ts` la parte sotto `listSets` (che non
cambia). Sparisce l'import di `traduciRiga`: i testi non passano più di qui.
I commenti esistenti su `listedInSetId`, `posizione` e la scheda condivisa fra
stampe restano validi e si conservano; il commento `ponytail:` sul «dettaglio
che viaggia con la griglia» si toglie, perché questa È la mossa che annunciava.

```ts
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

function assembla(images: StampaGrezza[]) {
  const costruisci = (card: StampaGrezza['card']) => {
    const fronte = card.faces[0]
    return {
      card: { cardNo: card.cardNo, rarity: card.rarity, cardType: card.cardType },
      // FP-022 e FP-023 non hanno una scheda pubblicata: senza faccia, la
      // stampa si mostra lo stesso ma nessun filtro la prende.
      front: fronte
        ? {
            name: fronte.name,
            color: coloreDiFaccia(fronte),
            cost: fronte.cost,
            // I nomi dei tratti viaggiano (50 kB sull'intero catalogo):
            // il filtro per tratto ne ha bisogno su tutte le carte visibili.
            tratti: fronte.traits.map((t) => t.trait.name),
          }
        : null,
    }
  }

  // Una scheda per carta unica, riusata come STESSO riferimento in tutte le
  // sue stampe: il serializzatore di React la scrive una volta sola.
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
    // Il retro appartiene alla STAMPA, non alla carta: l'art alternativa di
    // un Leader ha il proprio retro, e /api/carta conosce solo la stampa
    // base. Per questo resta qui (21 kB sull'intero catalogo).
    backImage: image.card.images.find((i) => i.variant === image.variant) ?? null,
  }))
}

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

export type SetWithCards = NonNullable<Awaited<ReturnType<typeof getSetWithCards>>>
export type Printing = SetWithCards['printings'][number]
```

Con `import type { Prisma } from '@/generated/prisma'` in testa al file.

- [x] **Step 3: Le due stringhe del caricamento**

In `src/lib/testi/it.ts`, area `carta`:

```ts
carico: 'Carico la scheda…',
nonDisponibile: 'Il sito ufficiale non pubblica la scheda di questa carta.',
```

In `src/lib/testi/en.ts`:

```ts
carico: 'Loading the card…',
nonDisponibile: 'The official site does not publish this card’s data.',
```

- [x] **Step 4: `CardDialog` chiede la scheda**

In `src/components/CardDialog.tsx`. Import nuovi:

```tsx
import { chiedi } from '@/components/AnteprimaCarta'
import type { SchedaCarta } from '@/lib/queries/carta'
```

Stato ed effetto, accanto agli hook esistenti (sempre prima di ogni uscita
anticipata):

```tsx
const [scheda, setScheda] = useState<SchedaCarta | null>(null)
const [inCarico, setInCarico] = useState(false)

// La scheda arriva da /api/carta quando la modale si apre. `chiedi` è la
// stessa cache dell'anteprima del costruttore: una carta già guardata di là
// non si richiede di qua, e viceversa.
useEffect(() => {
  if (!printing) return
  let annullato = false
  setScheda(null)
  setInCarico(true)
  chiedi(printing.card.cardNo).then((s) => {
    if (annullato) return
    setScheda(s)
    setInCarico(false)
  })
  return () => {
    annullato = true
  }
}, [printing])
```

Le derivazioni nel corpo (dopo `if (!printing) return …`) cambiano così —
`back` non esiste più nel payload, il retro viene dalla scheda:

```tsx
const { card, image, isAlternate, front, backImage } = printing
const retro = scheda?.retro ?? null
const giravolta = Boolean(retro && backImage?.localPath)
const faccia = awakened && retro ? retro : scheda
const illustrazione = awakened && backImage?.localPath ? backImage.localPath : image.localPath
const nome = (awakened ? retro?.nome : null) ?? front?.name ?? '—'
```

`<h2>` mostra `{nome}` (il nome è già in griglia: compare subito, senza
aspettare la scheda). Seriale, rarità e chip alt-art in testa restano su
`card`/`image` come oggi.

Le sezioni Statistiche / Tratti / Abilità / «Si ottiene da» si rendono da
`faccia` (che ora è una `FacciaCarta`, con i nomi italiani dei campi) e si
avvolgono nello stato di caricamento:

```tsx
{faccia ? (
  <>
    <Sezione titolo={t.carta.statistiche}>
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3">
        <Dato etichetta={t.carta.tipo}>{TIPI_CARTA[card.cardType] ?? card.cardType}</Dato>
        <Dato etichetta={t.carta.colore}>{faccia.colore ?? '—'}</Dato>
        <Dato etichetta={t.carta.costo}>
          {faccia.costo ?? '—'}
          {faccia.costoSpecificato.length ? (
            <span className="ml-1.5 text-[var(--color-text-muted)]">{faccia.costoSpecificato.join(' ')}</span>
          ) : null}
        </Dato>
        <Dato etichetta={t.carta.potenza}>{faccia.potenza?.toLocaleString(t.locale) ?? '—'}</Dato>
        <Dato etichetta={t.carta.potenzaCombo}>{faccia.potenzaCombo?.toLocaleString(t.locale) ?? '—'}</Dato>
      </div>
    </Sezione>

    {faccia.tratti.length ? (
      <Sezione titolo={t.carta.tratti}>
        <div className="flex flex-wrap gap-1.5">
          {faccia.tratti.map((nome) => (
            <span key={nome} className="rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-2)] px-2 py-1 text-xs text-[var(--color-text-secondary)]">
              {nome}
            </span>
          ))}
        </div>
      </Sezione>
    ) : null}

    {faccia.skills.length ? (
      <Sezione
        titolo={t.carta.abilita}
        azioni={
          /* Il commutatore IT/EN, identico a oggi: le traduzioni sono nostre,
             non ufficiali, e l'originale inglese resta a un click. */
          <div className="flex shrink-0 gap-1">
            <button type="button" className="chip !px-2 !py-1 !text-[11px]" aria-pressed={italiano} onClick={() => impostaLingua('it')}>
              IT
            </button>
            <button type="button" className="chip !px-2 !py-1 !text-[11px]" aria-pressed={!italiano} onClick={() => impostaLingua('en')}>
              EN
            </button>
          </div>
        }
      >
        <RigheAbilita skills={faccia.skills} skillsIt={faccia.skillsIt} />
      </Sezione>
    ) : null}

    {scheda?.ottenutaDa ? (
      <Sezione titolo={t.carta.ottenutaDa}>
        <p className="text-sm text-[var(--color-text-secondary)]">{scheda.ottenutaDa}</p>
      </Sezione>
    ) : null}
  </>
) : (
  <p className="mt-8 text-sm text-[var(--color-text-muted)]">
    {inCarico ? t.carta.carico : t.carta.nonDisponibile}
  </p>
)}
```

- [x] **Step 5: L'helper dei test di ricerca segue la forma nuova**

In `tests/lib/search.test.ts`, la fabbrica `stampa` si allinea al `Printing`
magro (i test esistenti non cambiano):

```ts
function stampa(cardNo: string, name: string, color: string | null, cardType: string, cost: number | null) {
  return {
    card: { cardNo, cardType, rarity: null },
    image: { variant: '' },
    isAlternate: false,
    front: { name, color, cost, tratti: [] },
  } as unknown as Printing
}
```

- [x] **Step 6: Verifica eseguita**

```bash
npx tsc --noEmit && npm run lint && npm test
```

Poi le misure rifatte, con uno script usa e getta nello scratchpad che importi
`getSetWithCards`, faccia `JSON.stringify` delle `printings` e stampi i kB di
FB01, PROMO e della somma su tutti i set di `listSets`. Attesi (misurati in
fase di progetto): FB01 ≤ 40 kB, PROMO ≤ 150 kB, totale ≤ 750 kB — contro i
126 / 612 / 2.904 di prima.

```bash
for p in espansioni/fb01 espansioni/promo; do curl -s http://localhost:3000/$p -o /tmp/pg.html && echo "$p $(wc -c < /tmp/pg.html)"; done
```

L'HTML di fb01 era 621 kB e quello di promo 2.675 kB: riportare i valori
nuovi, che devono essere nettamente più bassi.

Infine via CDP su `/espansioni/fb01`: aprire la scheda di FB01-001, `attendi`
che la sezione Abilità contenga almeno una riga (asserire sul CONTEGGIO delle
righe, non sul testo), verificare che compaiano potenza, potenza combo,
rarità e «Si ottiene da», e che il giravolta del Leader mostri il retro
Awakened. Ricerca e filtri della griglia devono funzionare come prima.

---

## Task 3: L'espansione «Tutte»

**Files:**
- Modify: `src/lib/queries/cards.ts`
- Modify: `src/app/espansioni/[code]/page.tsx`
- Modify: `src/components/CardBrowser.tsx`
- Modify: `src/components/CardGrid.tsx`
- Modify: `src/components/SetSelector.tsx`
- Modify: `src/lib/testi/it.ts`, `src/lib/testi/en.ts`

**Interfaces:**
- Produce: `catalogoCompleto(): Promise<Printing[]>`; le props nuove di
  `CardBrowser` — `{ printings, setCode, set: { code: string; name: string } | null, sets: { code: string; name: string }[], queryIniziale: string }`.
- Consuma: `SELECT_STAMPA` e `assembla` dal Task 2; `t.catalogo.tutte`,
  `t.catalogo.cercaOvunque` (definite qui).

- [x] **Step 1: La query del catalogo completo**

In `src/lib/queries/cards.ts`, sotto `getSetWithCards`:

```ts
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
```

- [x] **Step 2: Le stringhe nelle due lingue**

`src/lib/testi/it.ts`, area `catalogo`:

```ts
tutte: 'Tutte le espansioni',
cercaOvunque: 'Cerca in tutte le espansioni',
```

`src/lib/testi/en.ts`:

```ts
tutte: 'All sets',
cercaOvunque: 'Search across all sets',
```

- [x] **Step 3: La pagina fa due mestieri**

`src/app/espansioni/[code]/page.tsx` diventa, per intero:

```tsx
import { notFound } from 'next/navigation'
import CardBrowser from '@/components/CardBrowser'
import { catalogoCompleto, getSetWithCards, listSets } from '@/lib/queries/cards'
import { testiServer } from '@/lib/testi/server'

/**
 * `tutte` è un codice riservato: la griglia di tutto il catalogo. Non può
 * collidere con un set vero — i codici di Bandai sono maiuscoli e la rotta
 * li normalizza, ma nessun set si chiama TUTTE.
 *
 * L'intestazione (titolo, conteggi, selettore) la rende CardBrowser: il
 * conteggio delle possedute vive in localStorage, quindi è client, e si
 * calcola dalle stampe — che CardBrowser riceve già. Renderla qui
 * significherebbe passargliele due volte.
 */
export default async function EspansionePage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>
  searchParams: Promise<{ q?: string }>
}) {
  const [{ code }, { q }] = await Promise.all([params, searchParams])
  const tutte = code === 'tutte'
  const [printings, set, sets, t] = await Promise.all([
    tutte ? catalogoCompleto() : null,
    tutte ? null : getSetWithCards(code),
    listSets(),
    testiServer(),
  ])

  if (!tutte && !set) notFound()

  return (
    <div className="shell pt-10 pb-20">
      <span className="font-display text-sm uppercase tracking-[0.22em] text-[var(--color-accent)]">
        {t.catalogo.occhiello}
      </span>
      <CardBrowser
        printings={printings ?? set!.printings}
        setCode={set?.code ?? 'TUTTE'}
        set={set ? { code: set.code, name: set.name } : null}
        sets={sets}
        queryIniziale={q ?? ''}
      />
    </div>
  )
}
```

- [x] **Step 4: `CardBrowser` assume l'intestazione**

Firma e stato iniziale:

```tsx
export default function CardBrowser({
  printings,
  setCode,
  set,
  sets,
  queryIniziale,
}: {
  printings: Printing[]
  /** 'TUTTE' per il catalogo completo. */
  setCode: string
  /** `null` per «Tutte le espansioni»: il titolo viene dal dizionario. */
  set: { code: string; name: string } | null
  sets: { code: string; name: string }[]
  /** Il `?q=` con cui si arriva dal link «Cerca in tutte le espansioni». */
  queryIniziale: string
}) {
  const [filtri, setFiltri] = useState<Filtri>({ ...FILTRI_VUOTI, query: queryIniziale })
```

Subito prima del `return`, il conteggio delle carte uniche (lo stesso calcolo
che faceva la pagina):

```tsx
const carteUniche = useMemo(() => new Set(printings.map((p) => p.card.cardNo)).size, [printings])
```

E in testa al JSX restituito (dentro il frammento, prima della barra di
ricerca), l'intestazione che era della pagina — markup identico, spostato:

```tsx
<div className="mt-5 flex flex-wrap items-end justify-between gap-6 text-[var(--color-text)]">
  <div>
    <h1 className="font-display text-4xl font-semibold tracking-[0.02em]">
      {set ? (
        <>
          <span className="text-[var(--color-accent)]">{set.code}</span> {set.name}
        </>
      ) : (
        t.catalogo.tutte
      )}
    </h1>
    <div className="text-[var(--color-text-muted)] mt-1">
      {t.catalogo.conteggio(carteUniche, printings.length)}
    </div>
  </div>
  <SetSelector sets={sets} current={setCode} />
</div>
```

Attenzione al ramo `printings.length === 0` (il set vuoto): anche lì ora va
resa l'intestazione sopra la `CardGrid`, o EVENT perderebbe titolo e
selettore.

- [x] **Step 5: La voce «TUTTE» nel selettore**

In `src/components/SetSelector.tsx`:

```tsx
// «Tutte le espansioni» è una voce d'interfaccia, non un set di Bandai: il
// nome vive nel dizionario e cambia lingua; il codice TUTTE no.
const opzioni = [{ code: 'TUTTE', name: t.catalogo.tutte }, ...sets]
const attuale = opzioni.find((s) => s.code === current)
```

La lista delle voci itera su `opzioni` invece che su `sets`. Il `router.push`
esistente — `` `/espansioni/${s.code.toLowerCase()}` `` — produce da sé
`/espansioni/tutte`: non serve un caso speciale.

- [x] **Step 6: Il vicolo cieco guadagna l'uscita**

In `src/components/CardGrid.tsx`, il ramo dei zero risultati con filtri
attivi:

```tsx
import Link from 'next/link'
// …
if (printings.length === 0) {
  const q = query.trim()
  return (
    <p className="mt-10 text-[var(--color-text-muted)]">
      {q ? t.catalogo.vuotoRicerca(q) : t.catalogo.vuotoFiltri}
      {/* Da un set, zero risultati non vuol dire che la carta non esiste:
          34 carte «Broly» stanno in 10 set e nessuna in FB01. Il link porta
          la stessa query sul catalogo completo. Su TUTTE non c'è un
          "altrove" più grande, quindi niente link. */}
      {q && setCode !== 'TUTTE' ? (
        <>
          {' '}
          <Link
            href={`/espansioni/tutte?q=${encodeURIComponent(q)}`}
            className="text-[var(--color-accent)] hover:text-[var(--color-accent-hover)]"
          >
            {t.catalogo.cercaOvunque}
          </Link>
        </>
      ) : null}
    </p>
  )
}
```

- [x] **Step 7: Verifica eseguita**

```bash
npx tsc --noEmit && npm run lint && npm test
curl -s -o /dev/null -w 'tutte %{http_code} %{time_total}s\n' http://localhost:3000/espansioni/tutte
curl -s -o /dev/null -w 'fb01 %{http_code}\n' http://localhost:3000/espansioni/fb01
curl -s -o /dev/null -w 'event %{http_code}\n' http://localhost:3000/espansioni/event
curl -s -o /dev/null -w 'inesistente %{http_code}\n' http://localhost:3000/espansioni/zz99
```

Attesi: 200, 200, 200 (EVENT conserva intestazione e messaggio suo), 404.

Via CDP:
- su `/espansioni/tutte`, `attendi` la griglia e contare i riquadri: 3.341;
  l'intestazione dice «2054 carte · 3341 stampe» e il titolo è «Tutte le
  espansioni» (in EN: «All sets»);
- su `/espansioni/fb01`, cercare «Broly»: zero risultati E il link; cliccarlo,
  `attendi` la griglia di tutte con la query già nel campo e verificare che i
  risultati siano ≥ 34;
- dal selettore, scegliere «Tutte le espansioni» e tornare a FB01.

---

## Task 4: La collezione si conta e si filtra

**Files:**
- Modify: `src/lib/collezione.ts`
- Modify: `src/lib/search.ts`
- Modify: `src/components/CardBrowser.tsx`
- Modify: `src/lib/testi/it.ts`, `src/lib/testi/en.ts`
- Modify: `tests/lib/search.test.ts`

**Interfaces:**
- Produce: `useCollezione(): ReadonlySet<string>`;
  `Filtri.possesso: 'tutte' | 'possedute' | 'mancanti'`;
  `filtra(printings, f, possedute?: ReadonlySet<string>)`.
- Consuma: `idStampa` da `collezione.ts` (l'identità di possesso resta la
  stampa); `Printing` dal Task 2.

- [x] **Step 1: I test del filtro di possesso**

In `tests/lib/search.test.ts`:

```ts
test('il filtro di possesso guarda la STAMPA, non la carta', () => {
  const possedute = new Set(['FB01-011'])

  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, possesso: 'possedute' }, possedute))).toEqual(['Vegeta'])
  expect(filtra(catalogo, { ...FILTRI_VUOTI, possesso: 'mancanti' }, possedute)).toHaveLength(catalogo.length - 1)
})

test('senza insieme delle possedute, «possedute» non mostra nulla e «tutte» tutto', () => {
  expect(filtra(catalogo, { ...FILTRI_VUOTI, possesso: 'possedute' })).toHaveLength(0)
  expect(filtra(catalogo, FILTRI_VUOTI)).toHaveLength(catalogo.length)
})
```

Eseguire `npm test -- search`: falliscono (la chiave `possesso` non esiste).

- [x] **Step 2: `Filtri` e `filtra`**

In `src/lib/search.ts`. **`idStampa` si trasferisce qui da `collezione.ts`**,
che lo ri-esporta: `collezione.ts` è `'use client'`, e nel Task 5 il modulo
server `queries/ricerca.ts` importerà da `search.ts` — una dipendenza da un
modulo client lo contaminerebbe. `search.ts` è già la libreria pura condivisa,
e gli import esistenti (`CardTile`, `CardDialog`) non cambiano.

```ts
/**
 * L'art alternativa è una carta fisica diversa dalla canonica: si possiede,
 * si scambia e si cerca per conto proprio. L'identità di "posseduta" è quindi
 * la STAMPA, non la carta. (Trasferita da collezione.ts, che la ri-esporta:
 * qui la usa `filtra`, e questo modulo deve restare importabile dal server.)
 */
export const idStampa = (cardNo: string, variant: string) => `${cardNo}${variant}`

export type Filtri = {
  query: string
  colori: string[]
  tipi: string[]
  costi: number[]
  possesso: 'tutte' | 'possedute' | 'mancanti'
}

export const FILTRI_VUOTI: Filtri = { query: '', colori: [], tipi: [], costi: [], possesso: 'tutte' }

const NESSUNA: ReadonlySet<string> = new Set()

export function filtra(printings: Printing[], f: Filtri, possedute: ReadonlySet<string> = NESSUNA) {
  const qn = normalizza(f.query)

  return printings.filter((p) => {
    const face = p.front
    const colore = face?.color
    if (f.colori.length && !(colore === 'ALL' || (colore && f.colori.includes(colore)))) return false
    if (f.tipi.length && !f.tipi.includes(p.card.cardType)) return false
    if (f.costi.length && !(face?.cost != null && f.costi.includes(face.cost))) return false
    if (f.possesso !== 'tutte') {
      // L'identità di possesso è la stampa: l'alt-art si colleziona per sé.
      const ha = possedute.has(idStampa(p.card.cardNo, p.image.variant))
      if (ha !== (f.possesso === 'possedute')) return false
    }
    return combaciaTesto(qn, p)
  })
}
```

- [x] **Step 3: `useCollezione` e la ri-esportazione**

In `src/lib/collezione.ts`, la definizione locale di `idStampa` diventa una
ri-esportazione (il commento di dottrina si è trasferito con la funzione):

```ts
export { idStampa } from '@/lib/search'
```

E sotto `usePosseduta`:

```ts
const VUOTA: ReadonlySet<string> = new Set()

/**
 * L'intero insieme delle stampe possedute, per chi deve contare o filtrare —
 * il conteggio «possedute N / M» e il filtro a tre stati. `usePosseduta`
 * resta per i riquadri: un booleano per riquadro evita di ridisegnare la
 * griglia a ogni spunta.
 *
 * Lo snapshot è il Set che `commutaPossesso` già sostituisce (mai muta): il
 * riferimento cambia solo quando cambia il contenuto, che è esattamente ciò
 * che `useSyncExternalStore` chiede. Sul server non c'è localStorage: lì
 * l'insieme è vuoto e i numeri veri compaiono all'idratazione, come già il
 * bagliore verde delle carte possedute.
 */
export function useCollezione(): ReadonlySet<string> {
  return useSyncExternalStore(
    iscrivi,
    () => {
      carica()
      return posseduti
    },
    () => VUOTA,
  )
}
```

- [x] **Step 4: Le stringhe nelle due lingue**

`src/lib/testi/it.ts`, area `catalogo`:

```ts
possedute: (n: number, totale: number) => `possedute ${n} / ${totale}`,
gruppoCollezione: 'Collezione',
possessoTutte: 'Tutte',
possessoPossedute: 'Possedute',
possessoMancanti: 'Mancanti',
```

`src/lib/testi/en.ts`:

```ts
possedute: (n, totale) => `owned ${n} / ${totale}`,
gruppoCollezione: 'Collection',
possessoTutte: 'All',
possessoPossedute: 'Owned',
possessoMancanti: 'Missing',
```

- [x] **Step 5: Conteggio e tre stati in `CardBrowser`**

```tsx
import { idStampa, useCollezione } from '@/lib/collezione'
// …
const possedute = useCollezione()
const nPossedute = useMemo(
  () => printings.reduce((n, p) => n + (possedute.has(idStampa(p.card.cardNo, p.image.variant)) ? 1 : 0), 0),
  [printings, possedute],
)
```

La riga del conteggio nell'intestazione (quella introdotta nel Task 3):

```tsx
<div className="text-[var(--color-text-muted)] mt-1">
  {t.catalogo.conteggio(carteUniche, printings.length)} · {t.catalogo.possedute(nPossedute, printings.length)}
</div>
```

`visibili` passa l'insieme: `filtra(printings, filtri, possedute)`, con
`possedute` fra le dipendenze del `useMemo`. `attivi` conta anche il possesso:
`+ (filtri.possesso !== 'tutte' ? 1 : 0)`.

Il gruppo, accanto a Colore/Tipo/Costo (i tre stati sono esclusivi, un solo
`aria-pressed` acceso):

```tsx
<Gruppo etichetta={t.catalogo.gruppoCollezione}>
  {(
    [
      ['tutte', t.catalogo.possessoTutte],
      ['possedute', t.catalogo.possessoPossedute],
      ['mancanti', t.catalogo.possessoMancanti],
    ] as const
  ).map(([stato, etichetta]) => (
    <button
      key={stato}
      type="button"
      className="chip"
      aria-pressed={filtri.possesso === stato}
      onClick={() => setFiltri((f) => ({ ...f, possesso: stato }))}
    >
      {etichetta}
    </button>
  ))}
</Gruppo>
```

- [x] **Step 6: Verifica eseguita**

```bash
npm test -- search && npx tsc --noEmit && npm run lint
```

Via CDP su `/espansioni/fb01`:
- leggere «possedute N / 163» nell'intestazione;
- spuntare una carta come posseduta e `attendi` che il conteggio salga di 1;
- «Possedute» mostra solo le spuntate; «Mancanti» le altre; i due numeri
  sommano a 163; «Tutte» ripristina;
- su `/espansioni/tutte`, il conteggio è sul totale 3.341.

Riportare i numeri letti.

---

## Task 5: Rarità, tratti e testo delle abilità

**Files:**
- Create: `src/lib/queries/ricerca.ts`
- Create: `src/app/api/ricerca-testo/route.ts`
- Create: `tests/queries/ricerca.test.ts`
- Modify: `src/lib/search.ts`
- Modify: `src/lib/etichette.ts`
- Modify: `src/components/CardBrowser.tsx`
- Modify: `src/components/CardDialog.tsx`
- Modify: `tests/lib/search.test.ts`
- Modify: `src/lib/testi/it.ts`, `src/lib/testi/en.ts`

**Interfaces:**
- Produce: `Filtri` += `rarita: string[]`, `tratti: string[]`;
  `filtra(printings, f, possedute?, perTesto?: ReadonlySet<string> | null)`;
  `MIN_TESTO = 3` in `search.ts` (condiviso client/server);
  `cercaTesto(q: string): Promise<string[]>` e `invalidaIndice()` in
  `queries/ricerca.ts`; `GET /api/ricerca-testo?q=…` → `{ carte: string[] }`;
  `RARITA` in `etichette.ts`; prop `onTratto: (nome: string) => void` su
  `CardDialog`.
- Consuma: `normalizza` da `search.ts`, `traduciRiga` da
  `traduzioni/frasi.ts` (server-only, MAI da un client component), `Tendina`
  e `Freccia` da `components/Tendina.tsx`.

- [x] **Step 1: I test dei filtri client**

In `tests/lib/search.test.ts` l'helper `stampa` guadagna rarità e tratti
espliciti:

```ts
function stampa(
  cardNo: string,
  name: string,
  color: string | null,
  cardType: string,
  cost: number | null,
  extra: { rarity?: string | null; tratti?: string[] } = {},
) {
  return {
    card: { cardNo, cardType, rarity: extra.rarity ?? null },
    image: { variant: '' },
    isAlternate: false,
    front: { name, color, cost, tratti: extra.tratti ?? [] },
  } as unknown as Printing
}
```

Nel `catalogo` di prova, dare a Vegeta `{ rarity: 'SR', tratti: ['Saiyan'] }`
e a Son Gohan `{ rarity: 'C', tratti: ['Saiyan', 'Earthling'] }`. Test nuovi:

```ts
test('rarità e tratti filtrano in OR, come i colori', () => {
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, rarita: ['SR'] }))).toEqual(['Vegeta'])
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, tratti: ['Saiyan'] }))).toEqual(['Vegeta', 'Son Gohan'])
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, tratti: ['Earthling'] }))).toEqual(['Son Gohan'])
})

test('le carte senza rarità non le prende nessun chip', () => {
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, rarita: ['C'] }))).toEqual(['Son Gohan'])
})

test('l’insieme della ricerca nel testo interseca gli altri filtri', () => {
  const perTesto = new Set(['FB01-011', 'FB01-042'])

  expect(soloNomi(filtra(catalogo, FILTRI_VUOTI, undefined, perTesto))).toEqual(['Vegeta', 'Son Gohan'])
  expect(soloNomi(filtra(catalogo, { ...FILTRI_VUOTI, rarita: ['SR'] }, undefined, perTesto))).toEqual(['Vegeta'])
})
```

Eseguire `npm test -- lib/search`: falliscono.

- [x] **Step 2: `Filtri`, `filtra`, `MIN_TESTO`, `RARITA`**

In `src/lib/search.ts`:

```ts
export type Filtri = {
  query: string
  colori: string[]
  tipi: string[]
  costi: number[]
  rarita: string[]
  tratti: string[]
  possesso: 'tutte' | 'possedute' | 'mancanti'
}

export const FILTRI_VUOTI: Filtri = {
  query: '',
  colori: [],
  tipi: [],
  costi: [],
  rarita: [],
  tratti: [],
  possesso: 'tutte',
}

/**
 * Sotto questa soglia (caratteri normalizzati) la ricerca nel testo non
 * parte: due lettere stanno dentro mezzo catalogo. Vive qui, e non
 * nell'endpoint, perché anche il client deve saperlo per non chiamare invano.
 */
export const MIN_TESTO = 3
```

E in `filtra`, dopo il filtro sui costi (la firma guadagna il quarto
parametro):

```ts
export function filtra(
  printings: Printing[],
  f: Filtri,
  possedute: ReadonlySet<string> = NESSUNA,
  perTesto: ReadonlySet<string> | null = null,
) {
  // …
    if (f.rarita.length && !(p.card.rarity && f.rarita.includes(p.card.rarity))) return false
    if (f.tratti.length && !f.tratti.some((nome) => face?.tratti.includes(nome))) return false
    // …dopo il blocco del possesso:
    if (perTesto && !perTesto.has(p.card.cardNo)) return false
  // …
}
```

In `src/lib/etichette.ts`:

```ts
/** Le rarità nell'ordine del gioco, da comune a segreta, poi Leader e promo. */
export const RARITA = ['C', 'UC', 'R', 'SR', 'SCR', 'L', 'PR']
```

- [x] **Step 3: L'indice dei testi sul server, col suo test**

`tests/queries/ricerca.test.ts`:

```ts
import { afterAll, beforeEach, expect, test } from 'vitest'
import { prisma } from '@/lib/prisma'
import { cercaTesto, invalidaIndice } from '@/lib/queries/ricerca'
import { reset } from '../helpers/db'

beforeEach(async () => {
  await reset()
  // L'indice è una cache di modulo: fra un test e l'altro il database cambia.
  invalidaIndice()
})
afterAll(async () => {
  await reset()
  await prisma.$disconnect()
})

/** Righe inventate brevi: niente testi reali di Bandai nei test. */
async function seed() {
  const set = await prisma.set.create({
    data: { code: 'FB01', name: 'Awakened Pulse', type: 'BOOSTER', officialCategoryId: 583001 },
  })
  await prisma.card.create({
    data: {
      cardNo: 'FB01-010',
      setId: set.id,
      cardType: 'BATTLE',
      faces: { create: [{ side: 'FRONT', name: 'A', specifiedCost: [], skills: ['[Auto] Xyzzy the barrier.'] }] },
    },
  })
  await prisma.card.create({
    data: {
      cardNo: 'FB01-001',
      setId: set.id,
      cardType: 'LEADER',
      faces: {
        create: [
          { side: 'FRONT', name: 'B', specifiedCost: [], skills: ['[Activate:Main] Grault once.'] },
          { side: 'BACK', name: 'B', specifiedCost: [], skills: ['[Permanent] Plugh forever.'] },
        ],
      },
    },
  })
}

test('trova nel testo ignorando maiuscole e separatori', async () => {
  await seed()

  expect(await cercaTesto('xyzzy')).toEqual(['FB01-010'])
  expect(await cercaTesto('XY-zzy')).toEqual(['FB01-010'])
})

test('cerca anche sul retro Awakened dei Leader', async () => {
  await seed()

  expect(await cercaTesto('plugh')).toEqual(['FB01-001'])
})

test('sotto i tre caratteri normalizzati risponde vuoto', async () => {
  await seed()

  expect(await cercaTesto('xy')).toEqual([])
})
```

`src/lib/queries/ricerca.ts`:

```ts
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
```

`src/app/api/ricerca-testo/route.ts`:

```ts
import { cercaTesto } from '@/lib/queries/ricerca'

/**
 * La ricerca nel testo delle abilità. Sta sul server perché l'indice nelle
 * due lingue pesa più dell'intera griglia magra (misurato: 1.059 kB contro
 * 702): viaggiano i seriali trovati, non i testi.
 */
export async function GET(richiesta: Request) {
  const q = new URL(richiesta.url).searchParams.get('q') ?? ''
  return Response.json({ carte: await cercaTesto(q) })
}
```

Eseguire `npm test -- ricerca`: passano.

- [x] **Step 4: Le stringhe nelle due lingue**

`src/lib/testi/it.ts`, area `catalogo`:

```ts
gruppoRarita: 'Rarità',
gruppoTratto: 'Tratto',
tuttiITratti: 'Tutti i tratti',
trattiScelti: (n: number) => `${n} tratti`,
cercaTesto: 'Cerca nel testo delle abilità',
cercaTestoAria: 'Cerca nel testo delle abilità di tutte le carte',
```

Area `carta`:

```ts
filtraTratto: (nome: string) => `Mostra le carte con il tratto ${nome}`,
```

`src/lib/testi/en.ts`:

```ts
gruppoRarita: 'Rarity',
gruppoTratto: 'Trait',
tuttiITratti: 'All traits',
trattiScelti: (n) => `${n} traits`,
cercaTesto: 'Search skill text',
cercaTestoAria: 'Search the skill text of every card',
// e in carta:
filtraTratto: (nome) => `Show cards with the ${nome} trait`,
```

I nomi dei tratti NON si traducono: sono dati di Bandai, `Saiyan` resta
`Saiyan` in tutte e due le lingue.

- [x] **Step 5: I controlli in `CardBrowser`**

Le opzioni dedotte dalle stampe (dentro il `useMemo` di `opzioni`):

```tsx
const rarita = new Set<string>()
const tratti = new Set<string>()
for (const p of printings) {
  if (p.card.rarity) rarita.add(p.card.rarity)
  for (const nome of p.front?.tratti ?? []) tratti.add(nome)
}
// nel return:
rarita: RARITA.filter((r) => rarita.has(r)),
tratti: [...tratti].sort(),
```

`commuta` allarga le chiavi:
`<K extends 'colori' | 'tipi' | 'costi' | 'rarita' | 'tratti'>`.

Lo stato e l'effetto della ricerca nel testo (con `normalizza` e `MIN_TESTO`
importati da `@/lib/search`):

```tsx
const [testo, setTesto] = useState('')
const [perTesto, setPerTesto] = useState<ReadonlySet<string> | null>(null)

/**
 * La ricerca nel testo è l'unico filtro che costa una richiesta: 300 ms di
 * debounce, e sotto MIN_TESTO caratteri normalizzati non parte proprio —
 * l'endpoint risponderebbe comunque vuoto. `annullato` scarta la risposta di
 * una query ormai vecchia: senza, due risposte fuori ordine mostrerebbero i
 * risultati della query sbagliata.
 */
useEffect(() => {
  if (normalizza(testo).length < MIN_TESTO) {
    setPerTesto(null)
    return
  }
  let annullato = false
  const timer = setTimeout(() => {
    fetch(`/api/ricerca-testo?q=${encodeURIComponent(testo.trim())}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ carte: string[] }>) : { carte: [] }))
      .then((d) => !annullato && setPerTesto(new Set(d.carte)))
      .catch(() => !annullato && setPerTesto(null))
  }, 300)
  return () => {
    annullato = true
    clearTimeout(timer)
  }
}, [testo])
```

`visibili` diventa `filtra(printings, filtri, possedute, perTesto)` (con
`perTesto` nelle dipendenze); `attivi` aggiunge
`+ filtri.rarita.length + filtri.tratti.length + (testo.trim() ? 1 : 0)`;
il pulsante «Azzera filtri» fa anche `setTesto('')`.

Il campo, accanto a quello del nome (stessa classe del campo esistente, senza
lista di suggerimenti):

```tsx
<input
  type="text"
  value={testo}
  onChange={(e) => setTesto(e.target.value)}
  placeholder={t.catalogo.cercaTesto}
  aria-label={t.catalogo.cercaTestoAria}
  className="w-full max-w-xs rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2.5 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-faint)] focus:border-[var(--color-accent)] focus:outline-none"
/>
```

Il gruppo delle rarità, fra Costo e Collezione:

```tsx
{opzioni.rarita.length > 1 ? (
  <Gruppo etichetta={t.catalogo.gruppoRarita}>
    {opzioni.rarita.map((r) => (
      <button key={r} type="button" className="chip" aria-pressed={filtri.rarita.includes(r)} onClick={() => commuta('rarita', r)}>
        {r}
      </button>
    ))}
  </Gruppo>
) : null}
```

La tendina dei tratti (riusa `Tendina`; le voci non chiudono al click, è una
selezione multipla):

```tsx
{opzioni.tratti.length > 0 ? (
  <Gruppo etichetta={t.catalogo.gruppoTratto}>
    <Tendina
      etichetta={t.catalogo.gruppoTratto}
      larghezzaLista="w-64"
      pulsante={(aperta) => (
        <span className="flex min-w-40 items-center justify-between gap-3 px-3 py-1.5 text-sm">
          <span className="truncate">
            {filtri.tratti.length === 0
              ? t.catalogo.tuttiITratti
              : filtri.tratti.length === 1
                ? filtri.tratti[0]
                : t.catalogo.trattiScelti(filtri.tratti.length)}
          </span>
          <Freccia aperta={aperta} />
        </span>
      )}
    >
      {() =>
        opzioni.tratti.map((nome) => (
          <li key={nome} role="presentation">
            <button
              type="button"
              role="option"
              aria-selected={filtri.tratti.includes(nome)}
              onClick={() => commuta('tratti', nome)}
              className={`w-full px-4 py-2 text-left text-sm hover:bg-[var(--color-surface-3)] focus:bg-[var(--color-surface-3)] focus:outline-none ${
                filtri.tratti.includes(nome) ? 'text-[var(--color-accent)]' : 'text-[var(--color-text-secondary)]'
              }`}
            >
              {nome}
            </button>
          </li>
        ))
      }
    </Tendina>
  </Gruppo>
) : null}
```

E il ponte dalla scheda: `CardDialog` riceve il gesto,

```tsx
<CardDialog
  printing={dettaglio}
  onClose={() => setDettaglio(null)}
  onTratto={(nome) => {
    // Un click su un tratto È la domanda «che altre carte con questo tratto
    // ci sono?»: si imposta quel tratto come unico filtro e si chiude.
    setFiltri((f) => ({ ...f, tratti: [nome] }))
    setDettaglio(null)
  }}
/>
```

- [x] **Step 6: I tratti cliccabili nella scheda**

In `src/components/CardDialog.tsx`, la prop nuova nella firma:

```tsx
export default function CardDialog({
  printing,
  onClose,
  onTratto,
}: {
  printing: Printing | null
  onClose: () => void
  onTratto: (nome: string) => void
})
```

E gli `<span>` dei tratti (dal Task 2) diventano bottoni:

```tsx
{faccia.tratti.map((nome) => (
  <button
    key={nome}
    type="button"
    onClick={() => onTratto(nome)}
    title={t.carta.filtraTratto(nome)}
    className="rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-2)] px-2 py-1 text-xs text-[var(--color-text-secondary)] hover:border-[var(--color-accent)] hover:text-[var(--color-text)]"
  >
    {nome}
  </button>
))}
```

- [x] **Step 7: Verifica eseguita**

```bash
npm test && npx tsc --noEmit && npm run lint
curl -s 'http://localhost:3000/api/ricerca-testo?q=pesca%202' | python3 -c 'import json,sys; print(len(json.load(sys.stdin)["carte"]))'
curl -s 'http://localhost:3000/api/ricerca-testo?q=draw%202' | python3 -c 'import json,sys; print(len(json.load(sys.stdin)["carte"]))'
curl -s 'http://localhost:3000/api/ricerca-testo?q=xy' | python3 -c 'import json,sys; print(len(json.load(sys.stdin)["carte"]))'
```

Attesi sui dati veri: «pesca 2» e «draw 2» rispondono entrambe 63; «xy» (due
caratteri) risponde 0.

Via CDP su `/espansioni/tutte`:
- filtro rarità SCR: 27 carte;
- tendina tratti, scegliere un tratto e verificare che la griglia si
  restringa e il pulsante mostri il nome scelto;
- scrivere «when attacking» nel campo del testo, `attendi` che la griglia si
  restringa (339 carte attese);
- aprire una scheda, cliccare un tratto: la scheda si chiude e la griglia
  mostra solo quel tratto;
- «Azzera filtri» riporta tutto, campo del testo compreso.

Riportare i numeri letti.

---

## Task 6: La verifica di tutta l'applicazione

**Files:**
- Create: uno script usa e getta nello scratchpad, non nel progetto.

- [x] **Step 1: Il giro completo via CDP, nelle due lingue**

Con gli helper dello scratchpad (`cdp.mjs`), per `it` e per `en` (cookie
`dbztcg_lingua`, `path=/`):

1. `/espansioni/fb01`: intestazione con «possedute», scheda di una carta con
   abilità caricate, tratto cliccato che filtra;
2. `/espansioni/tutte`: 3.341 riquadri, ricerca «Broly» ≥ 34 risultati,
   «pesca 2»/«draw 2» nel campo del testo;
3. un mazzo con combo: il riepilogo elenca i conteggi nel formato della
   lingua (5.000 contro 5,000);
4. nessuna parola spia dell'altra lingua nel testo visibile delle pagine
   toccate (stessa lista del test sui dizionari).

Tutte le attese con `attendi`, mai a tempo fisso.

- [x] **Step 2: Verifica eseguita**

```bash
npm test && npx tsc --noEmit && npm run lint && npm run build
for p in espansioni/fb01 espansioni/tutte espansioni/event decks; do curl -s -o /dev/null -w "$p %{http_code}\n" http://localhost:3000/$p; done
```

Il `build` deve chiudersi pulito. Riportare, per ciascun punto del giro CDP,
cosa è stato controllato e cosa si è letto.

---

## Task finale: Review

- [x] **Step 1: Review con Fable**

Come prescrive `CLAUDE.md`, il codice passa da una review lanciata con il tool
Agent e `model: "fable"`. Chiedere in particolare di verificare **eseguendo**:

- che nel payload di `/espansioni/fb01` non viaggi più nessun testo di
  abilità (guardare l'HTML servito da `curl`, non la pagina idratata);
- che la scheda funzioni anche sulla stampa alt-art di un Leader (il retro
  giusto, non quello canonico);
- che «pesca 2» e «draw 2» diano lo stesso insieme di carte;
- che ogni stringa nuova esista in TUTT'E DUE i dizionari e che il test delle
  parole spia passi;
- che i test non contengano testi reali delle skill;
- che il filtro di possesso e il conteggio usino l'identità di STAMPA
  (`cardNo + variant`), non di carta.

- [x] **Step 2: Verifica eseguita**

```bash
npm test && npx tsc --noEmit && npm run lint && npm run build
```
