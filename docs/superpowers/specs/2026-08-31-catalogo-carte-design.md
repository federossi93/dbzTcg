# Catalogo carte Fusion World — design

Data: 2026-08-31

## Obiettivo

Sostituire l'elenco di espansioni scritto a mano in `App.tsx` con un catalogo
completo delle carte del Dragon Ball Super Card Game Fusion World, alimentato da
un database PostgreSQL popolato dal sito ufficiale Bandai: tutte le espansioni,
gli starter deck e le promo, con immagini e dati di gioco.

## Decisioni prese

| Ambito | Scelta |
|---|---|
| Architettura | Migrazione a Next.js full-stack (App Router), Prisma legge il DB nei server component |
| Immagini | Scaricate in locale sotto `public/cards/`, fuori da git |
| Database | PostgreSQL 17 in Docker locale |
| Scopo | Fetta verticale: migrazione + schema + scraper + catalogo per espansione funzionante |
| Fuori scope | Deck builder e collezione utente: la voce DECKS resta un placeholder inerte |

## La fonte dati

Base: `https://www.dbs-cardgame.com/fw/en/cardlist/`

Verificato sul campo:

- Il sito è **interamente server-side**. Nessuna API JSON, nessun rendering
  client: si parsifica l'HTML con `cheerio`, senza browser headless.
- Le lingue disponibili sono solo `en` e `jp`. **Non esiste una versione
  italiana**: i dati carta saranno in inglese, la UI resta in italiano.
- Il menu dei filtri contiene l'elenco completo dei set come coppie
  `data-val` → nome, ad esempio `583001` → `BOOSTER PACK -AWAKENED PULSE- [FB01]`.
  Sono **28 categorie**: FB01–FB11, ST01, SB01–SB02, FS01–FS12, Promotion Card,
  Release Event Pack.
- Lista per set: `?search=true&category[0]=<id>`. Ogni carta è un `<li>` con
  codice, nome e URL immagine. La pagina dichiara il conteggio atteso nella forma
  `Result <N> cards` (FB01: 163, FB11: 162, Promotion Card: 731).
- Dettaglio: `detail.php?card_no=<codice>`. Campi in ordine fisso: codice,
  rarità, tipo carta, colore, costo, costo specificato, power, combo power,
  special traits, skill, provenienza, prodotti.

### Irregolarità osservate, che lo schema deve reggere

1. **I Leader sono a doppia faccia.** Nome, colore, power, traits e skill hanno
   due valori, uno per faccia. Le statistiche appartengono alla faccia, non alla
   carta.
2. **I nomi dei file immagine non sono ricostruibili** dal codice: `FB01-001_f.webp`
   (Leader), `FB01-003.webp` (normale), suffisso `_p1`/`_p2`/`_p3` per gli alt-art.
   Vanno letti dall'HTML, mai costruiti per concatenazione.
3. **Le liste espongono solo il fronte.** L'immagine del retro di un Leader
   (`_b`, e in versione alt-art `_b_p1`) compare unicamente nella pagina di
   dettaglio. Le liste da sole perderebbero tutti i retro.
4. **Non tutti i codici seguono il formato `XXnn-nnn`.** La categoria Promo
   contiene i namespace `E-01`, `E01-*`, `FP-*`.
5. **La rarità può mancare** (le Energy Marker non ne hanno). I valori assenti
   sono resi come `-` e vanno normalizzati a `null`, non a `0`.
6. **Lo stesso `cardNo` compare in più categorie**: 22 codici FB01 sono elencati
   anche sotto Promotion Card.
7. **Le varianti alt-art hanno dati di gioco identici** alla carta base: cambia
   solo l'immagine. Una sola richiesta di dettaglio basta a coprire i dati di
   tutte le varianti di un codice. Fa eccezione il solo recupero degli URL: per
   i Leader serve una richiesta per variante, perché è l'unico posto in cui
   compare l'URL del retro corrispondente.
8. **Il Release Event Pack non è enumerabile.** La sua pagina non è una griglia
   vuota: il sito risponde con il proprio messaggio di guardia «Too many search
   results. Please adjust the search items.» Verificato che non si tratti di un
   filtro ignorato: una ricerca senza categoria non mostra quel messaggio, una
   categoria inesistente nemmeno, e Promotion Card restituisce regolarmente 731
   voci. Solo la categoria 583902 lo innesca, e restringere per colore non la
   sblocca. **Le sue carte non sono quindi recuperabili da questa pipeline**: è
   un limite noto, non un difetto dello scraper. Il set viene comunque registrato
   in `Set` con zero carte.

### Regola di risoluzione dei conflitti

Un `cardNo` identifica una sola carta, quindi una sola riga `Card`. Il set di
appartenenza è quello il cui codice è prefisso del `cardNo`; se nessun set
corrisponde (`E-01`, `FP-*`), è la categoria in cui la carta è stata trovata.

Le altre categorie in cui il codice compare non creano righe duplicate:
contribuiscono varianti immagine (`CardImage.listedInSetId`). Questo è
coerente con quanto osservato: la lista Promo di `FB01-004` non ripete
l'immagine base, ma fornisce esattamente `_p1`, `_p2`, `_p3`. Le promo *sono*
gli alt-art.

## Modello dati

```prisma
enum SetType  { BOOSTER STORY_BOOSTER MANGA_BOOSTER STARTER_DECK PROMO EVENT_PACK }
enum CardType { LEADER BATTLE EXTRA ENERGY_MARKER }
enum CardSide { FRONT BACK }

model Set {
  id                 Int      @id @default(autoincrement())
  code               String   @unique   // "FB11", "FS01", "PROMO"
  name               String
  type               SetType
  officialCategoryId Int      @unique   // 583011
  expectedCardCount  Int?               // da "Result N cards"
  cards              Card[]
}

model Card {
  id           Int      @id @default(autoincrement())
  cardNo       String   @unique         // "FB11-001", "E-01"
  setId        Int
  set          Set      @relation(fields: [setId], references: [id])
  rarity       String?                  // null sulle Energy Marker
  cardType     CardType
  obtainedFrom String?                  // "Where to get it"
  faces        CardFace[]
  images       CardImage[]
  updatedAt    DateTime @updatedAt
}

model CardFace {
  id            Int      @id @default(autoincrement())
  cardId        Int
  card          Card     @relation(fields: [cardId], references: [id], onDelete: Cascade)
  side          CardSide
  name          String
  color         String?
  cost          Int?
  specifiedCost String[]                // ["R","R"]
  power         Int?
  comboPower    Int?
  skills        String[]
  traits        FaceTrait[]
  @@unique([cardId, side])
}

model Trait     { id Int @id @default(autoincrement())  name String @unique  faces FaceTrait[] }
model FaceTrait { faceId Int  traitId Int  @@id([faceId, traitId]) }

model CardImage {
  id        Int      @id @default(autoincrement())
  cardId    Int
  card      Card     @relation(fields: [cardId], references: [id], onDelete: Cascade)
  side      CardSide
  variant   String                       // "" base, "_p1" alt-art
  sourceUrl String
  localPath String?                      // null finché non scaricata
  @@unique([cardId, side, variant])
}
```

`CardFace` è la scelta centrale: ogni carta ha almeno una faccia, i Leader ne
hanno due. Evita una fila di campi nullable `backName`/`backPower`/`backSkills` e
rende uniforme la query di lettura. I traits stanno sulla faccia perché è lì che
variano, e sono normalizzati in `Trait` per rendere filtrabile «Saiyan».

## Pipeline di ingestione

Quattro script indipendenti e idempotenti, ciascuno rieseguibile da solo:

1. `sets` — legge le 28 categorie dal menu filtri, upsert su `officialCategoryId`.
   I set futuri (FB12) entrano automaticamente al successivo rilancio.
2. `cards` — per ogni set scarica la lista, ne estrae codice, nome e URL
   immagine, applica la regola di risoluzione dei conflitti, upsert di `Card` e
   `CardImage`. Registra `expectedCardCount`.
3. `details` — per ogni `cardNo` distinto scarica `detail.php`, upsert di
   `CardFace` e `Trait`, e raccoglie gli URL immagine `_f` e `_b` che
   la pagina espone. Per le sole carte a doppia faccia ripete la richiesta con
   `&p=_pN` per ciascuna variante nota dalla lista, così da ottenere l'URL del
   retro alt-art senza costruirlo per concatenazione.
4. `images` — scarica i soli file con `localPath` nullo o assenti dal disco.

Vincoli comuni: chiavi naturali in upsert (mai duplicati), HTML grezzo in cache
sotto `.cache/` così i rilanci non ribattono il sito, concorrenza limitata a 5
richieste con una breve pausa, User-Agent esplicito.

Volume atteso: 28 set, circa 3.300 voci di lista, circa 2.500 richieste di
dettaglio più qualche centinaio per le varianti dei Leader, e circa 3.500
immagini per un totale stimato di 300 MB.

## Struttura del progetto

```
dbzTcg/
  docker-compose.yml            Postgres 17
  .env.example                  DATABASE_URL
  prisma/schema.prisma          + migrations/
  src/
    app/
      layout.tsx                html, font Barlow, NavBar
      globals.css               ex index.css, invariato
      espansioni/[code]/page.tsx
    components/                 NavBar, SetSelector, CardGrid, CardTile
    lib/prisma.ts               singleton, evita connessioni multiple in HMR
    lib/queries/cards.ts
  scripts/scraper/
    sets.ts list.ts detail.ts images.ts
    http.ts                     cache su disco e rate limit
    parsers/                    funzioni pure HTML -> oggetti
  public/cards/                 gitignored
  .cache/                       gitignored
```

Migrazione del codice esistente:

- `src/index.css` diventa `src/app/globals.css` senza modifiche: i token `@theme`
  di Tailwind v4 restano l'unica fonte del design.
- `src/components/NavBar.tsx` passa invariato. DECKS resta una voce inerte.
- `src/App.tsx` si scompone: layout in `layout.tsx`, il `<select>` in un client
  component, la griglia carte in un server component che interroga Prisma.
  L'array `ESPANSIONI` sparisce, sostituito dalla tabella `Set`. Questo corregge
  anche il refuso «Reaging Roar», che nel catalogo ufficiale è «Raging Roar».
- Lo stato del set selezionato passa da stato React locale all'**URL**
  (`/espansioni/fb01`), così la pagina è condivisibile e renderizzabile lato
  server.
- Vengono rimossi `index.html`, `main.tsx`, `vite.config.ts`, `App.css`.
- `.oxlintrc.json` resta: oxlint continua a funzionare.

## Test e verifica

I parser sono funzioni pure da HTML a oggetti: si testano offline su fixture
salvate, senza rete. Test prima del parser (TDD). Runner: Vitest.

| Fixture | Cosa dimostra |
|---|---|
| Dettaglio Leader FB11-001 | due facce, traits e skill distinti per faccia |
| Dettaglio Leader FB11-001 | estrae sia l'URL `_f` sia quello `_b` |
| Dettaglio Battle FB11-002 | `comboPower` null e non 0 quando il sito scrive `-` |
| Dettaglio Battle FB11-020 | `comboPower` valorizzato |
| Dettaglio Energy Marker E-01 | rarità e colore null, codice fuori formato |
| Lista FB01 | varianti `_f` e `_p1` mappate correttamente |
| Lista Promotion Card | regola dei conflitti: nessuna `Card` duplicata, solo varianti |
| Lista Release Event Pack | set vuoto produce lista vuota, non un'eccezione |
| Menu filtri | 28 categorie con `SetType` corretto, verificate per famiglia |

Test di integrazione sull'idempotenza: invocare `ingestCards()` due volte,
servita da una cache su disco preparata con una fixture, e verificare che il
numero di righe non cambi. È il rischio principale di una pipeline progettata
per essere rilanciata, e il test deve chiamare la funzione vera: eseguire
upsert scritti a mano dentro il test dimostrerebbe soltanto che Postgres non
duplica su chiave unica, non che questa pipeline sia idempotente. Lo stesso
test copre l'invariante da cui dipende l'ingestione dei dettagli, cioè che una
nuova passata non sovrascriva un `cardType` già corretto.

Script `verify`: confronta `expectedCardCount` dichiarato dal sito con le righe
effettive nel DB, set per set, e segnala gli scostamenti. È il controllo che
rende dimostrabile l'affermazione «ci sono tutte le carte» invece di lasciarla
asserita.

Verifica finale manuale: avviare l'app, aprire `/espansioni/fb01` e constatare
che carte e immagini compaiano davvero.

## Rischi

- **Il sito cambia struttura HTML.** Mitigazione: i parser sono isolati in
  `parsers/` con fixture, un cambiamento rompe i test invece di produrre dati
  silenziosamente sbagliati.
- **Peso delle immagini** (circa 300 MB): fuori da git, ricostruibili in
  qualsiasi momento rilanciando `images`.
- **Le immagini sono asset Bandai.** Uso personale e locale. Un'eventuale
  pubblicazione online richiederebbe di riconsiderare la scelta.
- **Carico sul sito ufficiale**: mitigato da cache su disco, concorrenza
  limitata e download incrementale delle sole immagini mancanti.
