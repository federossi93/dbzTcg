# La lingua dell'interfaccia

**Data:** 2026-09-02
**Stato:** approvata

## Il problema

Il selettore IT/ENG in navbar cambia oggi solo i testi delle carte. L'interfaccia
— pulsanti, etichette, messaggi di stato, motivi di rifiuto delle regole — è
italiana e cablata dentro i componenti. Chi sceglie ENG resta con un'interfaccia
italiana intorno a carte inglesi.

Il lavoro non è tradurre 83 stringhe: è decidere dove vivono, perché fra sei mesi
aggiungerne una sia ovvio e dimenticare l'inglese sia impossibile.

## Cosa si vuole ottenere

Un solo comando in navbar. IT mette in italiano l'interfaccia e i testi delle
carte; ENG mette entrambi in inglese. Nessuno sfarfallio al caricamento, nessuna
pagina bilingue, e `<html lang>` che dice il vero.

## Decisioni

### La lingua viaggia in un cookie

Cookie `dbztcg_lingua`, valori `it` | `en`, `path=/`, `SameSite=Lax`, un anno.

Il nome non contiene `:` — non è un token valido per un nome di cookie
(RFC 6265). I browser lo tollerano, ma non c'è ragione di rischiare.

`path=/` è obbligatorio e non un dettaglio: senza, un cookie scritto su `/decks`
non sarebbe visibile su `/espansioni`.

Non c'è migrazione dal `localStorage` di oggi. L'utente è uno e ricclicca una
volta.

### Il negozio di modulo sparisce

`src/lib/lingua.ts` usa oggi `useSyncExternalStore` su `localStorage`. Con il
cookie non serve più, e **tenerlo sarebbe attivamente sbagliato**.

Il motivo: `lingua.ts` è `'use client'`, ma durante l'SSR i client component
vengono resi comunque sul server, e lì `useSyncExternalStore` usa
`getServerSnapshot`, che il cookie della richiesta non può leggerlo — non c'è
`document`, e `cookies()` di `next/headers` è async e server-only, quindi non
importabile da un modulo client. Il primo paint sarebbe **bilingue**: le pagine
server in inglese e quasi tutta l'interfaccia, che è client, ancora in italiano
fino all'idratazione. Peggio della situazione attuale, dove almeno lo sfarfallio
è uniforme.

Al suo posto: il layout diventa `async`, legge `cookies()` e passa la lingua a un
provider client che la tiene in `useState`. Server e client partono dallo stesso
valore, quindi non c'è disallineamento.

```
layout.tsx (server)  ──cookies()──▶  <Provider lingua={…}>
                                          │ useState
                       useContext ◀───────┴──────▶ useContext
                    componenti client            NavBar (cambia)
```

`impostaLingua(nuova)` fa tre cose in quest'ordine: `setState` — così i client
component si aggiornano all'istante e il comando dentro la scheda della carta
resta immediato com'è oggi —, scrive il cookie, chiama `router.refresh()` perché
i server component rileggano il cookie.

### Il costo sulla cache è nullo (verificato)

Un `next build` reale mostra che `/decks/[id]` e `/espansioni/[code]` sono **già**
dinamiche: hanno parametri dinamici e nessun `generateStaticParams`, e
`cacheComponents` non è attivo. `cookies()` nel layout rende dinamiche in più
solo `/` (un redirect) e `/decks`, che non interrogano il database.

`router.refresh()` non perde stato client: la documentazione di Next 16 lo
garantisce, e in concreto il mazzo vive in `localStorage` fuori dalla portata del
refresh, mentre il pool è `useState` in `Costruttore` con un effect che dipende
da `[coloreLeader]`, che al cambio lingua non cambia. Si rifà solo
`listaLeader()`, 13 kB.

### Le stringhe stanno in due dizionari tipati

`src/lib/testi/it.ts` è la fonte di verità e detta il tipo:

```ts
export const it = {
  decks: {
    occhiello: 'I tuoi mazzi',
    vuoto: 'Non hai ancora nessun mazzo. Creane uno: si comincia scegliendo un Leader.',
    elimina: (nome: string) => `Elimina ${nome}`,
  },
}
export type Testi = typeof it
```

`src/lib/testi/en.ts` esporta `export const en: Testi = { … }`.

**Una stringa italiana aggiunta e dimenticata in inglese non compila.** Non serve
disciplina: serve `tsc`. È l'unica cosa che rende questo lavoro mantenibile nel
tempo.

Verificato con `tsc` strict sul progetto: i parametri non annotati in `en.ts`
vengono inferiti dal tipo contestuale (`copie: (max, cardNo) => …` riceve
`number` e `string`, non `any`); una chiave mancante, una stringa al posto di una
funzione e un parametro in più sono tutti errori di compilazione.

Due vincoli che ne derivano:

- **Niente `as const` su `it`.** Con `as const` i tipi delle stringhe si
  restringono ai loro letterali e `en.ts` dovrebbe ripetere le frasi italiane
  alla lettera.
- Un'arità **minore** in `en.ts` passa il compilatore: è la regola standard di
  TypeScript sulle firme delle funzioni. Lo copre il test sul dizionario.

Interpolazione con funzioni, non con segnaposto in stringa: `(max, cardNo) =>`
invece di `'già {max} copie di {cardNo}'`. Le funzioni sono già tipate, non serve
un motore di sostituzione, e l'ordine delle parti si adatta alla lingua.

Alternative scartate: chiavi stringa in stile `t('decks.nuovo')` con file JSON —
i refusi diventano errori a runtime e per riavere i tipi serve generarli;
coppie in linea `<T it="…" en="…"/>` — non si vede mai la copia inglese tutta
insieme e non si può riusare una stringa.

### La logica di gioco smette di scrivere copia

`src/lib/mazzo.ts` restituisce oggi frasi italiane dalla logica pura:

```ts
if (quante >= MAX_COPIE) return `già ${MAX_COPIE} copie di ${c.cardNo}, il massimo consentito`
```

Finché le regole del gioco possiedono la copia, quelle frasi non sono traducibili
senza duplicare le regole. Diventano motivi strutturati:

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
```

`puoAggiungere` restituisce `true | Motivo`, `problemi` restituisce `Problema[]`.

I punti che li rendono sono tre — il `title` del pulsante in `PoolCarte`,
l'elenco delle mancanze in `ListaMazzo`, la prima mancanza in `/decks` — e devono
condividere **una** funzione, `testi.regole.motivo(m)` e `testi.regole.problema(p)`,
non tre `switch` destinati a divergere.

I test ci guadagnano: asseriscono sulla regola invece che sulla frase, quindi
riscrivere una frase italiana smette di rompere un test.

Effetto collaterale voluto: `PoolCarte` calcola oggi l'etichetta «· al massimo»
riducendo la regola delle quattro copie in linea
(`quante >= MAX_COPIE && !copieIllimitate && !dragonBall`). È già una divergenza
latente da `puoAggiungere`; qui l'etichetta deriva dall'esito, e la duplicazione
sparisce.

### Cosa non si traduce

- **Nomi delle carte, nomi delle espansioni, seriali.** Sono di Bandai, restano
  inglesi ovunque.
- **I nomi dei colori** (`Red`, `Blue`, `Green`, `Yellow`, `Black`) e i **tipi di
  carta** (`Leader`, `Battle`, `Extra`, `Energy Marker`, in `src/lib/etichette.ts`).
  Sono i termini stampati sulle carte e sono anche valori di dato — `coloriAmmessi('Red')`
  li confronta. Tradurli significherebbe tradurre il dato.
- **`«Mazzo senza nome»`**, il nome predefinito di un mazzo nuovo, non è
  interfaccia ma **dato**: finisce salvato in `localStorage`. I mazzi già creati
  conservano il nome italiano. È un nome, non una scritta.
- **La pagina 404** di `notFound()` resta quella predefinita di Next, in inglese.

### Le etichette delle skill restano dove sono

`src/lib/traduzioni.ts` traduce già `[When Attacking]` → `[Quando Attacca]` e
segue `useLingua` dentro `CardDialog`. Non c'è conflitto e non va spostato nel
nuovo dizionario: sono termini di gioco che vivono nei testi delle carte, non
copia dell'interfaccia. L'unica cosa da portare nel dizionario è il `title`
italiano del marcatore «EN» che segnala una riga non tradotta.

## Le 83 stringhe

| File | Quante | Note |
|---|---|---|
| `src/components/CardDialog.tsx` | 18 | 5 etichette Dato, 3 titoli sezione, aria e title del giravolta, Chiudi, possesso ×2, Cardmarket, marcatore EN |
| `src/components/Costruttore.tsx` | 11 | incluso il `confirm()` del cambio Leader e «Togli una copia di…» |
| `src/app/decks/page.tsx` | 9 | incluso il `confirm()` di eliminazione e l'aria-label Elimina |
| `src/components/CardTile.tsx` | 8 | tutte `aria-label` e `title` |
| `src/lib/mazzo.ts` | 7 | 4 motivi + 3 problemi |
| `src/components/PoolCarte.tsx` | 7 | inclusi caricamento, errore e «· al massimo» |
| `src/components/CardBrowser.tsx` | 7 | placeholder, aria, «N su M», «Azzera filtri», 3 etichette gruppo |
| `src/components/CardGrid.tsx` | 4 | i messaggi di vuoto |
| `src/components/NavBar.tsx` | 4 | «Italiano» e «English» restano nomi propri |
| `src/app/layout.tsx` | 2 | `metadata` |
| `src/app/espansioni/[code]/page.tsx` | 3 | «Catalogo carte», «N carte · M stampe» — **server component** |
| `src/components/ScegliLeader.tsx` | 2 | |
| `src/components/SetSelector.tsx` | 2 | |

Un terzo abbondante sono attributi — `aria-label`, `title`, `placeholder`. Un
controllo che guardi solo il testo visibile a schermo non li vede: è il motivo
per cui la verifica ha due gambe.

`src/app/layout.tsx` esporta `metadata` statico, che non può leggere il cookie:
diventa `generateMetadata` e prende `title` e `description` da un'area `meta` del
dizionario.

`CardDialog` chiama `toLocaleString('it-IT')` due volte, per potenza e potenza
combo: 5.000 contro 5,000. Il codice locale diventa una chiave del dizionario.

## Come si verifica

Tre gambe, perché nessuna da sola basta.

1. **`tsc`** — copre le chiavi mancanti, che sono l'errore più probabile.
2. **Un test sui due dizionari** — stessa forma, nessuna stringa vuota, arità
   delle funzioni non superiore a quella italiana (`<=`, non `===`: una frase
   inglese che legittimamente non usa un parametro non è un errore), e nessun
   residuo italiano in `en.ts`, cercato con una lista di parole spia (`carte`,
   `già`, `nessun`, `mazzo`, `il`, `della`). Questa è la gamba che vede gli
   attributi.
3. **Un controllo nel browser via CDP** — con il cookie su `en`, nessuna parola
   italiana nel testo visibile di `/decks`, `/decks/<id>` e `/espansioni/fb01`, e
   `<html lang="en">`. Più il contrario in italiano.

I sei punti di `tests/lib/mazzo.test.ts` che oggi asseriscono sulle frasi italiane
vanno riscritti sui `Motivo`. Non è un danno collaterale: è la prova che il
rifacimento ha funzionato.

## Cosa resta fuori

Una terza lingua. Il tipo `Testi` la accoglierebbe senza modifiche — un terzo
file e un valore in più nell'unione — ma finché non serve non si scrive.
