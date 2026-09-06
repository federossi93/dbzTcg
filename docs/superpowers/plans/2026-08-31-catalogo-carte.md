# Catalogo carte Fusion World — piano di implementazione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sostituire l'elenco di espansioni scritto a mano con un catalogo completo delle carte Fusion World, servito da PostgreSQL e popolato dal sito ufficiale Bandai.

**Architecture:** Next.js App Router legge PostgreSQL via Prisma nei server component. Una pipeline di script indipendenti e idempotenti parsifica l'HTML server-side del sito ufficiale con cheerio e popola il database. I parser sono funzioni pure testate offline su fixture HTML salvate.

**Tech Stack:** Next.js 16.3.4, React 19.2.8, TypeScript, Tailwind CSS 4.3.3, Prisma 7.10.0, PostgreSQL 17 (Docker), cheerio 1.2.0, Vitest 4.1.11, tsx 4.23.13.

**Spec:** `docs/superpowers/specs/2026-08-31-catalogo-carte-design.md`

## Global Constraints

- **Il progetto non è un repository git.** L'utente ha scelto esplicitamente di non usarlo. Ogni task si chiude con un passo di **verifica eseguita**, non con un commit. Non eseguire `git init` senza chiederlo.
- **Prisma va fissato a `7.10.0`**, sia `prisma` sia `@prisma/client`. Il tag `latest` di npm punta a `8.0.0-rc.12`, un release candidate: installare senza versione esplicita porterebbe una prerelease in produzione.
- **Base URL della fonte:** `https://www.dbs-cardgame.com/fw/en/cardlist/`. Le pagine sono server-side: si usa `cheerio`, mai un browser headless.
- **Nessun nome di file immagine va costruito per concatenazione.** Gli URL si leggono sempre dall'HTML (liste per i fronti, dettaglio per i retro).
- **I valori assenti sul sito sono la stringa `-`** e vanno normalizzati a `null` (o array vuoto), mai a `0`.
- **User-Agent obbligatorio** in ogni richiesta: `dbztcg-catalog/1.0 (personal project)`. Concorrenza massima 5.
- **Nei test non incollare il testo integrale delle skill delle carte** (materiale protetto di Bandai): asserire su prefissi, lunghezze e numero di elementi.
- `.cache/` e `public/cards/` non entrano mai nel versionamento: aggiungerli a `.gitignore` comunque, per il caso in cui git venga introdotto più avanti.

---

## Struttura dei file

| File | Responsabilità |
|---|---|
| `docker-compose.yml` | PostgreSQL 17 locale |
| `prisma/schema.prisma` | Modello dati completo |
| `src/lib/prisma.ts` | Singleton del client, evita connessioni multiple in HMR |
| `src/lib/queries/cards.ts` | Letture tipizzate per la UI |
| `src/app/layout.tsx` | Shell HTML, font, NavBar |
| `src/app/globals.css` | Token di design (ex `index.css`, invariato) |
| `src/app/espansioni/[code]/page.tsx` | Pagina catalogo di un set |
| `src/components/NavBar.tsx` | Navigazione (portata invariata) |
| `src/components/SetSelector.tsx` | Client component, naviga fra i set |
| `src/components/CardGrid.tsx` | Griglia delle carte |
| `src/components/CardTile.tsx` | Singola carta |
| `scripts/scraper/http.ts` | Fetch con cache su disco e limite di concorrenza |
| `scripts/scraper/parsers/sets.ts` | HTML del menu filtri → set |
| `scripts/scraper/parsers/list.ts` | HTML di lista → voci carta e immagini |
| `scripts/scraper/parsers/detail.ts` | HTML di dettaglio → facce, traits, prodotti |
| `scripts/scraper/ingest-sets.ts` | Upsert dei set |
| `scripts/scraper/ingest-cards.ts` | Upsert carte e immagini dei fronti |
| `scripts/scraper/ingest-details.ts` | Upsert facce, traits, prodotti, immagini dei retro |
| `scripts/scraper/download-images.ts` | Scarica i file mancanti |
| `scripts/scraper/verify.ts` | Confronta i conteggi attesi con il DB |

---

### Task 1: Migrazione a Next.js

Porta l'app da Vite a Next.js mantenendo identico l'aspetto attuale. L'elenco `ESPANSIONI` resta ancora scritto a mano: verrà sostituito dal database nel Task 10.

Questo task non ha test unitari: è un port di configurazione e layout, dove la verifica utile è che il build passi e che la pagina si veda. La disciplina TDD si applica dal Task 3 in poi, dove c'è logica da testare.

**Files:**
- Modify: `package.json`, `.gitignore`, `tsconfig.json`
- Create: `next.config.ts`, `postcss.config.mjs`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`
- Delete: `index.html`, `src/main.tsx`, `src/App.tsx`, `src/App.css`, `vite.config.ts`, `tsconfig.app.json`, `tsconfig.node.json`
- Keep unchanged: `src/components/NavBar.tsx`, `.oxlintrc.json`, `public/`

**Interfaces:**
- Consumes: niente (primo task)
- Produces: un'app Next.js avviabile con `npm run dev` su `http://localhost:3000`, con l'alias `@/*` → `src/*` disponibile a tutti i task successivi.

- [ ] **Step 1: Ferma il dev server Vite ancora attivo**

Se gira un processo sulla porta 5173, terminalo prima di procedere.

```bash
lsof -ti:5173 | xargs kill 2>/dev/null || true
```

- [ ] **Step 2: Sostituisci le dipendenze**

```bash
npm uninstall vite @vitejs/plugin-react @tailwindcss/vite
npm install next@16.3.4
npm install -D @tailwindcss/postcss@4.3.3
```

- [ ] **Step 3: Aggiorna gli script in `package.json`**

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "oxlint"
  }
}
```

Lascia `"type": "module"` invariato: Next.js lo supporta, e `postcss.config.mjs` ha estensione esplicita.

- [ ] **Step 4: Crea `postcss.config.mjs`**

```js
export default {
  plugins: {
    '@tailwindcss/postcss': {},
  },
}
```

- [ ] **Step 5: Crea `next.config.ts`**

```ts
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {}

export default nextConfig
```

- [ ] **Step 6: Sostituisci `tsconfig.json`**

Elimina `tsconfig.app.json` e `tsconfig.node.json`, poi scrivi un unico `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./src/*"] }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

- [ ] **Step 7: Sposta i token di design in `src/app/globals.css`**

Copia il contenuto di `src/index.css` in `src/app/globals.css` **senza modificarlo**: il blocco `@theme` è l'unica fonte del design. Poi elimina `src/index.css`.

- [ ] **Step 8: Crea `src/app/layout.tsx`**

I token dichiarano `Barlow` e `Barlow Condensed` ma oggi nessuno li carica, quindi l'app ricade su `system-ui`. `next/font` completa l'intenzione già presente nel CSS.

```tsx
import type { Metadata } from 'next'
import { Barlow, Barlow_Condensed } from 'next/font/google'
import NavBar from '@/components/NavBar'
import './globals.css'

const barlow = Barlow({
  subsets: ['latin'],
  weight: ['400', '600'],
  variable: '--font-barlow',
})

const barlowCondensed = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  variable: '--font-barlow-condensed',
})

export const metadata: Metadata = {
  title: 'dbzTcg — Catalogo carte Fusion World',
  description: 'Catalogo delle carte del Dragon Ball Super Card Game Fusion World',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it" className={`${barlow.variable} ${barlowCondensed.variable}`}>
      <body>
        <NavBar />
        {children}
      </body>
    </html>
  )
}
```

- [ ] **Step 9: Crea `src/app/page.tsx` portando il contenuto di `App.tsx`**

`NavBar` è già nel layout, quindi qui non va ripetuta. Il resto è il markup attuale, invariato.

```tsx
'use client'

import { useState } from 'react'

const ESPANSIONI = [
  { id: 'fb01', nome: 'Awakened Pulse' },
  { id: 'fb02', nome: 'Blazing Aura' },
  { id: 'fb03', nome: 'Raging Roar' },
]

export default function Home() {
  const [espansioneId, setEspansioneId] = useState<string>('fb01')
  const espansione = ESPANSIONI.find((esp) => esp.id === espansioneId)

  return (
    <div className="w-[90%] m-auto pt-10">
      <span className="text-[var(--color-accent)]">CATALOGO CARTE</span>
      <div className="flex justify-between text-[var(--color-text)] mt-5">
        <div>
          <span className="text-3xl">
            {espansione ? `${espansione.id.toUpperCase()}-${espansione.nome}` : 'Nessuna espansione'}
          </span>
        </div>
        <div className="text-xl">
          <label htmlFor="espansione">Seleziona Espansione</label>
          <div className="bg-[var(--color-border-strong)] rounded-lg p-4">
            <select
              id="espansione"
              value={espansioneId}
              onChange={(e) => setEspansioneId(e.target.value)}
            >
              {ESPANSIONI.map((esp) => (
                <option key={esp.id} value={esp.id}>
                  {esp.id.toUpperCase()}-{esp.nome}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  )
}
```

Nota: `fb03` era scritto «Reaging Roar»; il nome ufficiale è «Raging Roar». Dal Task 10 questi nomi arrivano dal database e il problema sparisce.

- [ ] **Step 10: Correggi l'import in `NavBar.tsx`**

Il file importa `'../App.css'`, che ora non esiste più. Rimuovi quella riga; il resto del componente resta identico.

- [ ] **Step 11: Elimina i file di Vite**

```bash
rm -f index.html src/main.tsx src/App.tsx src/App.css vite.config.ts tsconfig.app.json tsconfig.node.json
```

- [ ] **Step 12: Aggiorna `.gitignore`**

Aggiungi in coda:

```
.next
next-env.d.ts
.cache
public/cards
src/generated
.env
```

- [ ] **Step 13: Verifica il build**

Run: `npm run build`
Expected: build completato senza errori di TypeScript.

- [ ] **Step 14: Verifica visiva**

Run: `npm run dev`, poi apri `http://localhost:3000`.
Expected: sfondo scuro `#0e1116`, NavBar con «DBZ FUSION WORLD» e l'accento arancione, titolo «CATALOGO CARTE», select con tre espansioni funzionante. Deve essere indistinguibile dalla versione Vite, salvo i font ora effettivamente caricati.

---

### Task 2: PostgreSQL, schema Prisma e setup dei test

> **Correzione applicata durante l'esecuzione.** Il codice qui sotto era scritto
> con la sintassi di Prisma 6 e **non funziona** sulla 7.10.0 fissata dai vincoli:
> `url` dentro `datasource` viene rifiutato con l'errore P1012, e `new PrismaClient()`
> senza argomenti pretende un driver adapter. Il rimedio, prescritto dal messaggio
> d'errore stesso, è quello effettivamente implementato:
>
> - `datasource db` contiene solo `provider`;
> - l'URL vive in un nuovo `prisma.config.ts` (`datasource.url = env('DATABASE_URL')`);
> - `src/lib/prisma.ts` costruisce `new PrismaClient({ adapter })` con `PrismaPg`
>   da `@prisma/adapter-pg`, e ha `import 'dotenv/config'` come primo import perché
>   è l'unico modulo condiviso dai tre runtime (Next.js carica `.env` da sé, Vitest
>   e `tsx` no — e i Task 7-9 girano con `tsx`);
> - dipendenze aggiunte: `@prisma/adapter-pg`, `pg`, `@types/pg`, `dotenv`.
>
> I comandi di installazione più sotto vanno inoltre eseguiti con `--save-exact`:
> senza, npm registra `^7.10.0` e il vincolo di pin esatto resta violato.

**Files:**
- Create: `docker-compose.yml`, `.env`, `.env.example`, `prisma/schema.prisma`, `src/lib/prisma.ts`, `vitest.config.ts`, `tests/db/schema.test.ts`
- Modify: `package.json`

**Interfaces:**
- Consumes: l'app Next.js del Task 1
- Produces:
  - `prisma` — istanza `PrismaClient` esportata da `@/lib/prisma`
  - i modelli `Set`, `Card`, `CardFace`, `Trait`, `FaceTrait`, `CardImage`, `Product`, `CardProduct`
  - gli enum `SetType`, `CardType`, `CardSide` importabili da `@/generated/prisma`

- [ ] **Step 1: Crea `docker-compose.yml`**

```yaml
services:
  db:
    image: postgres:17-alpine
    container_name: dbztcg-db
    restart: unless-stopped
    environment:
      POSTGRES_USER: dbztcg
      POSTGRES_PASSWORD: dbztcg
      POSTGRES_DB: dbztcg
    ports:
      - '5432:5432'
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U dbztcg']
      interval: 5s
      retries: 10

volumes:
  pgdata:
```

- [ ] **Step 2: Crea `.env` e `.env.example`**

Entrambi con lo stesso contenuto (non ci sono segreti reali, il DB è locale):

```
DATABASE_URL="postgresql://dbztcg:dbztcg@localhost:5432/dbztcg?schema=public"
```

- [ ] **Step 3: Avvia il database e verifica che risponda**

```bash
docker compose up -d
docker compose ps
```

Expected: il servizio `db` risulta `healthy`.

- [ ] **Step 4: Installa Prisma alla versione fissata**

```bash
npm install @prisma/client@7.10.0
npm install -D prisma@7.10.0 tsx@4.23.13 vitest@4.1.11
```

Non usare `@latest`: porterebbe la 8.0.0-rc.

- [ ] **Step 5: Scrivi `prisma/schema.prisma`**

```prisma
generator client {
  provider = "prisma-client-js"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum SetType {
  BOOSTER
  STORY_BOOSTER
  MANGA_BOOSTER
  STARTER_DECK
  PROMO
  EVENT_PACK
}

enum CardType {
  LEADER
  BATTLE
  EXTRA
  ENERGY_MARKER
}

enum CardSide {
  FRONT
  BACK
}

model Set {
  id                 Int      @id @default(autoincrement())
  code               String   @unique
  name               String
  type               SetType
  officialCategoryId Int      @unique
  expectedCardCount  Int?
  cards              Card[]
}

model Card {
  id           Int           @id @default(autoincrement())
  cardNo       String        @unique
  setId        Int
  set          Set           @relation(fields: [setId], references: [id])
  rarity       String?
  cardType     CardType
  obtainedFrom String?
  updatedAt    DateTime      @updatedAt
  faces        CardFace[]
  images       CardImage[]
  products     CardProduct[]

  @@index([setId])
}

model CardFace {
  id            Int         @id @default(autoincrement())
  cardId        Int
  card          Card        @relation(fields: [cardId], references: [id], onDelete: Cascade)
  side          CardSide
  name          String
  color         String?
  cost          Int?
  specifiedCost String[]
  power         Int?
  comboPower    Int?
  skills        String[]
  traits        FaceTrait[]

  @@unique([cardId, side])
}

model Trait {
  id    Int         @id @default(autoincrement())
  name  String      @unique
  faces FaceTrait[]
}

model FaceTrait {
  faceId  Int
  face    CardFace @relation(fields: [faceId], references: [id], onDelete: Cascade)
  traitId Int
  trait   Trait    @relation(fields: [traitId], references: [id], onDelete: Cascade)

  @@id([faceId, traitId])
}

model CardImage {
  id        Int      @id @default(autoincrement())
  cardId    Int
  card      Card     @relation(fields: [cardId], references: [id], onDelete: Cascade)
  side      CardSide
  variant   String
  sourceUrl String
  localPath String?

  @@unique([cardId, side, variant])
}

model Product {
  id    Int           @id @default(autoincrement())
  name  String        @unique
  cards CardProduct[]
}

model CardProduct {
  cardId    Int
  card      Card    @relation(fields: [cardId], references: [id], onDelete: Cascade)
  productId Int
  product   Product @relation(fields: [productId], references: [id], onDelete: Cascade)

  @@id([cardId, productId])
}
```

- [ ] **Step 6: Applica la migrazione**

```bash
npx prisma migrate dev --name init
```

Expected: crea `prisma/migrations/<timestamp>_init/` e genera il client in `src/generated/prisma`.

- [ ] **Step 7: Crea `src/lib/prisma.ts`**

L'import del client generato usa un percorso **relativo**, non l'alias `@/`: questo file viene caricato sia da Next.js sia dagli script della pipeline eseguiti con `tsx`, e un percorso relativo funziona con entrambi senza dipendere dalla risoluzione dei `paths` del tsconfig.

```ts
import { PrismaClient } from '../generated/prisma'

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

export const prisma = globalForPrisma.prisma ?? new PrismaClient()

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
}
```

- [ ] **Step 8: Crea `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // I test di integrazione svuotano le tabelle prima di ogni caso, quindi
    // devono girare su un database DEDICATO: puntarli su quello di sviluppo
    // significherebbe cancellare il catalogo a ogni `npm test`.
    // dotenv non sovrascrive una variabile gia impostata, quindi questo valore
    // vince su quello di .env quando i moduli vengono importati.
    env: {
      DATABASE_URL: 'postgresql://dbztcg:dbztcg@localhost:5432/dbztcg_test?schema=public',
    },
    // Anche cosi restano nello stesso database di test e svuotano le stesse
    // tabelle: eseguirli in parallelo fra file li farebbe cancellare i dati a
    // vicenda, con fallimenti intermittenti. Una suite instabile e peggio di
    // nessuna suite, perche insegna a ignorare il rosso. I test dei parser
    // sono puri e velocissimi, quindi il costo della sequenzialita e nullo.
    fileParallelism: false,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
```

Aggiungi a `package.json`: `"test": "vitest run"`.

- [ ] **Step 9: Scrivi il test d'integrazione dello schema**

`tests/db/schema.test.ts`. Verifica i due vincoli su cui poggia tutta la pipeline: un `cardNo` è unico, e una faccia per lato è unica.

```ts
import { afterAll, beforeEach, expect, test } from 'vitest'
import { prisma } from '@/lib/prisma'

/**
 * Rete di sicurezza: se il cablaggio dell'ambiente dovesse mai rompersi, questi
 * test cancellerebbero il catalogo di sviluppo. Meglio fallire rumorosamente.
 */
function assertTestDatabase() {
  const url = process.env.DATABASE_URL ?? ''
  if (!url.includes('dbztcg_test')) {
    throw new Error(
      `I test svuotano il database, ma DATABASE_URL punta a "${url || '(non impostata)'}", ` +
        'che non e quello di test. Mi fermo invece di cancellare il catalogo.',
    )
  }
}

async function reset() {
  assertTestDatabase()
  await prisma.faceTrait.deleteMany()
  await prisma.cardProduct.deleteMany()
  await prisma.cardImage.deleteMany()
  await prisma.cardFace.deleteMany()
  await prisma.card.deleteMany()
  await prisma.trait.deleteMany()
  await prisma.product.deleteMany()
  await prisma.set.deleteMany()
}

beforeEach(reset)
afterAll(async () => {
  await reset()
  await prisma.$disconnect()
})

test('un Leader ha due facce con valori distinti', async () => {
  const set = await prisma.set.create({
    data: { code: 'FB11', name: 'Brightness of Hope', type: 'BOOSTER', officialCategoryId: 583011 },
  })

  await prisma.card.create({
    data: {
      cardNo: 'FB11-001',
      setId: set.id,
      rarity: 'L',
      cardType: 'LEADER',
      faces: {
        create: [
          { side: 'FRONT', name: 'Son Goku', color: 'Red', power: 15000, specifiedCost: [], skills: [] },
          { side: 'BACK', name: 'Son Goku', color: 'Red', power: 20000, specifiedCost: [], skills: [] },
        ],
      },
    },
  })

  const faces = await prisma.cardFace.findMany()
  expect(faces).toHaveLength(2)
  expect(faces.find((f) => f.side === 'FRONT')!.power).toBe(15000)
  expect(faces.find((f) => f.side === 'BACK')!.power).toBe(20000)
})

test('cardNo è unico a livello globale', async () => {
  const set = await prisma.set.create({
    data: { code: 'FB01', name: 'Awakened Pulse', type: 'BOOSTER', officialCategoryId: 583001 },
  })
  await prisma.card.create({ data: { cardNo: 'FB01-004', setId: set.id, cardType: 'BATTLE' } })

  await expect(
    prisma.card.create({ data: { cardNo: 'FB01-004', setId: set.id, cardType: 'BATTLE' } }),
  ).rejects.toThrow()
})

test('la rarità può essere assente sulle Energy Marker', async () => {
  const set = await prisma.set.create({
    data: { code: 'PROMO', name: 'Promotion Card', type: 'PROMO', officialCategoryId: 583901 },
  })
  const card = await prisma.card.create({
    data: { cardNo: 'E-01', setId: set.id, cardType: 'ENERGY_MARKER', rarity: null },
  })

  expect(card.rarity).toBeNull()
})
```

- [ ] **Step 10: Esegui i test**

Run: `npm test`
Expected: 3 test passati. Se falliscono con errore di connessione, il container non è avviato: `docker compose up -d`.

---

### Task 3: Livello HTTP con cache e limite di concorrenza

**Files:**
- Create: `scripts/scraper/http.ts`, `tests/scraper/http.test.ts`

**Interfaces:**
- Consumes: niente
- Produces:
  - `cachePath(url: string, cacheDir?: string): string`
  - `fetchHtml(url: string, opts?: { cacheDir?: string; fetchImpl?: typeof fetch }): Promise<string>`
  - `mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]>`
  - `BASE_URL: string` — `'https://www.dbs-cardgame.com/fw/en/cardlist/'`
  - `USER_AGENT: string`, `MAX_CONCURRENCY: number` (5), `DEFAULT_CACHE_DIR: string` (`.cache`)

- [ ] **Step 1: Scrivi i test che falliscono**

`tests/scraper/http.test.ts`:

```ts
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cachePath, fetchHtml, mapLimit } from '../../scripts/scraper/http'

let dir: string

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'dbztcg-'))
})

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

function okResponse(body: string) {
  return { ok: true, status: 200, text: async () => body } as unknown as Response
}

test('la prima richiesta scarica e scrive in cache', async () => {
  const fetchImpl = vi.fn(async () => okResponse('<html>uno</html>'))

  const html = await fetchHtml('https://example.test/a', { cacheDir: dir, fetchImpl })

  expect(html).toBe('<html>uno</html>')
  expect(fetchImpl).toHaveBeenCalledTimes(1)
  expect(await readFile(cachePath('https://example.test/a', dir), 'utf8')).toBe('<html>uno</html>')
})

test('la seconda richiesta legge dalla cache senza toccare la rete', async () => {
  const fetchImpl = vi.fn(async () => okResponse('<html>uno</html>'))

  await fetchHtml('https://example.test/a', { cacheDir: dir, fetchImpl })
  const html = await fetchHtml('https://example.test/a', { cacheDir: dir, fetchImpl })

  expect(html).toBe('<html>uno</html>')
  expect(fetchImpl).toHaveBeenCalledTimes(1)
})

test('URL diversi non condividono la stessa voce di cache', () => {
  expect(cachePath('https://example.test/a', dir)).not.toBe(cachePath('https://example.test/b', dir))
})

test('una risposta non ok solleva un errore e non scrive in cache', async () => {
  const fetchImpl = vi.fn(async () => ({ ok: false, status: 503, text: async () => '' }) as unknown as Response)

  await expect(fetchHtml('https://example.test/x', { cacheDir: dir, fetchImpl })).rejects.toThrow('503')
})

test('mapLimit conserva l\'ordine e non supera il limite di concorrenza', async () => {
  let attive = 0
  let picco = 0

  const risultati = await mapLimit([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
    attive++
    picco = Math.max(picco, attive)
    await new Promise((r) => setTimeout(r, 5))
    attive--
    return n * 2
  })

  expect(risultati).toEqual([2, 4, 6, 8, 10, 12, 14])
  expect(picco).toBeLessThanOrEqual(3)
})
```

- [ ] **Step 2: Esegui i test e verifica che falliscano**

Run: `npx vitest run tests/scraper/http.test.ts`
Expected: FAIL, il modulo `scripts/scraper/http` non esiste.

- [ ] **Step 3: Implementa `scripts/scraper/http.ts`**

```ts
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

export const BASE_URL = 'https://www.dbs-cardgame.com/fw/en/cardlist/'
export const USER_AGENT = 'dbztcg-catalog/1.0 (personal project)'
export const DEFAULT_CACHE_DIR = '.cache'
export const MAX_CONCURRENCY = 5

export function cachePath(url: string, cacheDir: string = DEFAULT_CACHE_DIR): string {
  const hash = createHash('sha1').update(url).digest('hex')
  return join(cacheDir, hash.slice(0, 2), `${hash}.html`)
}

export async function fetchHtml(
  url: string,
  opts: { cacheDir?: string; fetchImpl?: typeof fetch } = {},
): Promise<string> {
  const cacheDir = opts.cacheDir ?? DEFAULT_CACHE_DIR
  const fetchImpl = opts.fetchImpl ?? fetch
  const path = cachePath(url, cacheDir)

  try {
    return await readFile(path, 'utf8')
  } catch (err) {
    // Solo l'assenza del file e un cache miss. Qualunque altro errore di disco
    // va propagato: la cache non viene mai invalidata, quindi un guasto
    // silenzioso rimanderebbe quell'URL in rete per sempre, senza segnale.
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
  }

  const res = await fetchImpl(url, { headers: { 'user-agent': USER_AGENT } })
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} su ${url}`)
  }

  const html = await res.text()
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, html, 'utf8')
  return html
}

export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0

  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const i = next++
      if (i >= items.length) return
      results[i] = await fn(items[i], i)
    }
  })

  await Promise.all(workers)
  return results
}
```

- [ ] **Step 4: Esegui i test**

Run: `npx vitest run tests/scraper/http.test.ts`
Expected: 5 test passati.

---

### Task 4: Fixture e parser dei set

**Files:**
- Create: `tests/fixtures/` (8 file HTML), `scripts/scraper/parsers/sets.ts`, `tests/scraper/sets.test.ts`

**Interfaces:**
- Consumes: niente
- Produces:
  - `type ParsedSet = { code: string; name: string; type: SetType; officialCategoryId: number }`
  - `parseSets(html: string): ParsedSet[]`

- [ ] **Step 1: Scarica tutte le fixture**

Servono a questo task e ai due successivi. Vanno scaricate una volta sola e versionate insieme ai test.

```bash
mkdir -p tests/fixtures
B="https://www.dbs-cardgame.com/fw/en/cardlist"
UA="dbztcg-catalog/1.0 (personal project)"

curl -sL -A "$UA" "$B/"                                    -o tests/fixtures/cardlist.html
curl -sL -A "$UA" "$B/?search=true&category%5B0%5D=583001" -o tests/fixtures/list-fb01.html
curl -sL -A "$UA" "$B/?search=true&category%5B0%5D=583901" -o tests/fixtures/list-promo.html
curl -sL -A "$UA" "$B/?search=true&category%5B0%5D=583902" -o tests/fixtures/list-event.html
curl -sL -A "$UA" "$B/detail.php?card_no=FB11-001"         -o tests/fixtures/detail-leader.html
curl -sL -A "$UA" "$B/detail.php?card_no=FB11-002"         -o tests/fixtures/detail-battle-no-combo.html
curl -sL -A "$UA" "$B/detail.php?card_no=FB11-020"         -o tests/fixtures/detail-battle-combo.html
curl -sL -A "$UA" "$B/detail.php?card_no=E-01"             -o tests/fixtures/detail-energy-marker.html

wc -c tests/fixtures/*.html
```

Expected: otto file, nessuno vuoto. `list-event.html` è la fixture del set vuoto.

- [ ] **Step 2: Installa cheerio**

```bash
npm install cheerio@1.2.0
```

- [ ] **Step 3: Scrivi il test che fallisce**

`tests/scraper/sets.test.ts`:

```ts
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { parseSets } from '../../scripts/scraper/parsers/sets'

const html = readFileSync('tests/fixtures/cardlist.html', 'utf8')
const sets = parseSets(html)

test('trova tutte le 28 categorie ufficiali, con la composizione attesa', () => {
  expect(sets).toHaveLength(28)

  // Il totale da solo non dice COSA e cambiato; la composizione si.
  const perFamiglia = sets.reduce<Record<string, number>>((acc, s) => {
    const famiglia = /^[A-Z]{2}\d{2}$/.test(s.code) ? s.code.slice(0, 2) : 'SPECIALI'
    acc[famiglia] = (acc[famiglia] ?? 0) + 1
    return acc
  }, {})

  expect(perFamiglia).toEqual({ FB: 11, FS: 12, SB: 2, ST: 1, SPECIALI: 2 })
})

test('assegna il tipo giusto in base al prefisso del codice', () => {
  const byCode = Object.fromEntries(sets.map((s) => [s.code, s]))

  expect(byCode.FB01).toMatchObject({
    name: 'BOOSTER PACK -AWAKENED PULSE-',
    type: 'BOOSTER',
    officialCategoryId: 583001,
  })
  expect(byCode.FS01.type).toBe('STARTER_DECK')
  expect(byCode.SB01.type).toBe('MANGA_BOOSTER')
  expect(byCode.ST01.type).toBe('STORY_BOOSTER')
})

test('mappa le due categorie senza codice fra parentesi', () => {
  const byCode = Object.fromEntries(sets.map((s) => [s.code, s]))

  expect(byCode.PROMO).toMatchObject({ name: 'Promotion Card', type: 'PROMO', officialCategoryId: 583901 })
  expect(byCode.EVENT).toMatchObject({ name: 'Release Event Pack', type: 'EVENT_PACK', officialCategoryId: 583902 })
})

test('il nome non contiene il codice fra parentesi quadre', () => {
  for (const s of sets) {
    expect(s.name).not.toMatch(/\[[A-Z]{2}\d{2}\]$/)
  }
})

test('i codici e gli id sono tutti distinti', () => {
  expect(new Set(sets.map((s) => s.code)).size).toBe(sets.length)
  expect(new Set(sets.map((s) => s.officialCategoryId)).size).toBe(sets.length)
})
```

- [ ] **Step 4: Esegui il test e verifica che fallisca**

Run: `npx vitest run tests/scraper/sets.test.ts`
Expected: FAIL, modulo inesistente.

- [ ] **Step 5: Implementa `scripts/scraper/parsers/sets.ts`**

Nel menu i set sono `<a data-val="583001">BOOSTER PACK -AWAKENED PULSE- [FB01]</a>`. Le due categorie speciali non hanno il codice fra parentesi e vanno mappate a mano.

```ts
import * as cheerio from 'cheerio'

export type SetType = 'BOOSTER' | 'STORY_BOOSTER' | 'MANGA_BOOSTER' | 'STARTER_DECK' | 'PROMO' | 'EVENT_PACK'

export type ParsedSet = {
  code: string
  name: string
  type: SetType
  officialCategoryId: number
}

const PREFIX_TO_TYPE: Record<string, SetType> = {
  FB: 'BOOSTER',
  ST: 'STORY_BOOSTER',
  SB: 'MANGA_BOOSTER',
  FS: 'STARTER_DECK',
}

const SPECIAL_CATEGORIES: Record<string, { code: string; type: SetType }> = {
  'Promotion Card': { code: 'PROMO', type: 'PROMO' },
  'Release Event Pack': { code: 'EVENT', type: 'EVENT_PACK' },
}

export function parseSets(html: string): ParsedSet[] {
  const $ = cheerio.load(html)
  const sets: ParsedSet[] = []
  const seen = new Set<number>()

  $('a[data-val]').each((_, el) => {
    const officialCategoryId = Number($(el).attr('data-val'))
    const label = $(el).text().trim()
    if (!Number.isInteger(officialCategoryId) || seen.has(officialCategoryId)) return

    const withCode = label.match(/^(.*)\s*\[([A-Z]{2}\d{2})\]$/)
    if (withCode) {
      const code = withCode[2]
      const type = PREFIX_TO_TYPE[code.slice(0, 2)]
      if (!type) return
      seen.add(officialCategoryId)
      sets.push({ code, name: withCode[1].trim(), type, officialCategoryId })
      return
    }

    const special = SPECIAL_CATEGORIES[label]
    if (special) {
      seen.add(officialCategoryId)
      sets.push({ code: special.code, name: label, type: special.type, officialCategoryId })
    }
  })

  return sets
}
```

- [ ] **Step 6: Esegui i test**

Run: `npx vitest run tests/scraper/sets.test.ts`
Expected: 5 test passati.

---

### Task 5: Parser delle liste carte

**Files:**
- Create: `scripts/scraper/parsers/list.ts`, `tests/scraper/list.test.ts`

**Interfaces:**
- Consumes: niente
- Produces:
  - `type CardSide = 'FRONT' | 'BACK'`
  - `type ImageMeta = { side: CardSide; variant: string }`
  - `deriveImageMeta(cardNo: string, fileName: string): ImageMeta`
  - `type ParsedListEntry = { cardNo: string; name: string; side: CardSide; variant: string; sourceUrl: string }`
  - `type ParsedList = { expectedCount: number | null; entries: ParsedListEntry[] }`
  - `parseCardList(html: string): ParsedList`

- [ ] **Step 1: Scrivi il test che fallisce**

`tests/scraper/list.test.ts`:

```ts
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { deriveImageMeta, parseCardList } from '../../scripts/scraper/parsers/list'

const fb01 = parseCardList(readFileSync('tests/fixtures/list-fb01.html', 'utf8'))
const promo = parseCardList(readFileSync('tests/fixtures/list-promo.html', 'utf8'))
const event = parseCardList(readFileSync('tests/fixtures/list-event.html', 'utf8'))

test('legge il conteggio dichiarato dal sito', () => {
  expect(fb01.expectedCount).toBe(163)
  expect(promo.expectedCount).toBe(731)
})

// list-event.html non e una griglia vuota: e la pagina di guardia del sito
// («Too many search results»). Il parser deve restituire una lista vuota
// invece di sollevare, perche quella categoria non e enumerabile.
test('una pagina senza griglia carte produce una lista vuota, non un errore', () => {
  expect(event.entries).toEqual([])
  expect(event.expectedCount).toBeNull()
})

test('separa lato e variante dal nome del file', () => {
  expect(deriveImageMeta('FB01-001', 'FB01-001_f.webp')).toEqual({ side: 'FRONT', variant: '' })
  expect(deriveImageMeta('FB01-001', 'FB01-001_f_p1.webp')).toEqual({ side: 'FRONT', variant: '_p1' })
  expect(deriveImageMeta('FB01-003', 'FB01-003.webp')).toEqual({ side: 'FRONT', variant: '' })
  expect(deriveImageMeta('FB01-004', 'FB01-004_p2.webp')).toEqual({ side: 'FRONT', variant: '_p2' })
  expect(deriveImageMeta('FB11-001', 'FB11-001_b.webp')).toEqual({ side: 'BACK', variant: '' })
  expect(deriveImageMeta('FB11-001', 'FB11-001_b_p1.webp')).toEqual({ side: 'BACK', variant: '_p1' })
})

test('rifiuta un nome file che non appartiene alla carta', () => {
  expect(() => deriveImageMeta('FB01-001', 'FB01-999.webp')).toThrow()
})

test('il Leader FB01-001 ha la base e un alt-art, entrambi fronte', () => {
  const voci = fb01.entries.filter((e) => e.cardNo === 'FB01-001')

  expect(voci.map((v) => v.variant).sort()).toEqual(['', '_p1'])
  expect(voci.every((v) => v.side === 'FRONT')).toBe(true)
  expect(voci[0].name).toBe('Son Goku')
})

test('gli URL immagine sono assoluti e puntano alla cartella ufficiale', () => {
  const voce = fb01.entries.find((e) => e.cardNo === 'FB01-003')!

  expect(voce.sourceUrl).toBe('https://www.dbs-cardgame.com/fw/images/cards/card/en/FB01-003.webp')
})

test('la categoria Promo contribuisce solo varianti, mai l\'immagine base', () => {
  const voci = promo.entries.filter((e) => e.cardNo === 'FB01-004')

  expect(voci.length).toBeGreaterThan(0)
  expect(voci.map((v) => v.variant).sort()).toEqual(['_p1', '_p2', '_p3'])
  expect(voci.some((v) => v.variant === '')).toBe(false)
})

test('il nome della carta non include il codice', () => {
  for (const e of fb01.entries) {
    expect(e.name.startsWith(e.cardNo)).toBe(false)
    expect(e.name.length).toBeGreaterThan(0)
  }
})
```

- [ ] **Step 2: Esegui il test e verifica che fallisca**

Run: `npx vitest run tests/scraper/list.test.ts`
Expected: FAIL, modulo inesistente.

- [ ] **Step 3: Implementa `scripts/scraper/parsers/list.ts`**

Ogni carta è `<li class="cardItem">` con un `<a data-src="detail.php?card_no=...">` e un `<img alt="FB01-001 Son Goku" data-src="../../images/...">`. Il conteggio sta in `.resultTxt .num`.

```ts
import * as cheerio from 'cheerio'
import { BASE_URL } from '../http'

export type CardSide = 'FRONT' | 'BACK'

export type ImageMeta = { side: CardSide; variant: string }

export type ParsedListEntry = {
  cardNo: string
  name: string
  side: CardSide
  variant: string
  sourceUrl: string
}

export type ParsedList = {
  expectedCount: number | null
  entries: ParsedListEntry[]
}

export function deriveImageMeta(cardNo: string, fileName: string): ImageMeta {
  const base = fileName.replace(/\.webp$/i, '')
  if (!base.startsWith(cardNo)) {
    throw new Error(`l'immagine ${fileName} non appartiene alla carta ${cardNo}`)
  }

  let rest = base.slice(cardNo.length)
  let side: CardSide = 'FRONT'

  if (rest.startsWith('_b')) {
    side = 'BACK'
    rest = rest.slice(2)
  } else if (rest.startsWith('_f')) {
    rest = rest.slice(2)
  }

  return { side, variant: rest }
}

export function parseCardList(html: string): ParsedList {
  const $ = cheerio.load(html)

  const rawCount = $('.resultTxt .num').first().text().trim()
  const expectedCount = rawCount === '' ? null : Number(rawCount)

  const entries: ParsedListEntry[] = []

  $('li.cardItem').each((_, el) => {
    const detailHref = $(el).find('a[data-src]').attr('data-src')
    const imgSrc = $(el).find('img[data-src]').attr('data-src')
    const alt = $(el).find('img').attr('alt')?.trim() ?? ''
    if (!detailHref || !imgSrc) return

    const cardNo = new URL(detailHref, BASE_URL).searchParams.get('card_no')
    if (!cardNo) return

    const sourceUrl = new URL(imgSrc, BASE_URL).toString()
    const fileName = sourceUrl.split('/').pop() ?? ''
    const { side, variant } = deriveImageMeta(cardNo, fileName)
    const name = alt.startsWith(cardNo) ? alt.slice(cardNo.length).trim() : alt

    entries.push({ cardNo, name, side, variant, sourceUrl })
  })

  return { expectedCount, entries }
}
```

- [ ] **Step 4: Esegui i test**

Run: `npx vitest run tests/scraper/list.test.ts`
Expected: 8 test passati.

---

### Task 6: Parser del dettaglio carta

**Files:**
- Create: `scripts/scraper/parsers/detail.ts`, `tests/scraper/detail.test.ts`

**Interfaces:**
- Consumes: `CardSide` da `parsers/list`
- Produces:
  - `type ParsedFace = { side: CardSide; name: string; color: string | null; cost: number | null; specifiedCost: string[]; power: number | null; comboPower: number | null; skills: string[]; traits: string[] }`
  - `type ParsedDetail = { cardNo: string; rarity: string | null; cardType: 'LEADER' | 'BATTLE' | 'EXTRA' | 'ENERGY_MARKER'; obtainedFrom: string | null; products: string[]; faces: ParsedFace[]; images: { side: CardSide; sourceUrl: string }[] }`
  - `parseCardDetail(html: string): ParsedDetail`

- [ ] **Step 1: Scrivi il test che fallisce**

`tests/scraper/detail.test.ts`. Le asserzioni sulle skill usano prefissi e conteggi, mai il testo integrale.

```ts
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { parseCardDetail } from '../../scripts/scraper/parsers/detail'

const leader = parseCardDetail(readFileSync('tests/fixtures/detail-leader.html', 'utf8'))
const senzaCombo = parseCardDetail(readFileSync('tests/fixtures/detail-battle-no-combo.html', 'utf8'))
const conCombo = parseCardDetail(readFileSync('tests/fixtures/detail-battle-combo.html', 'utf8'))
const energy = parseCardDetail(readFileSync('tests/fixtures/detail-energy-marker.html', 'utf8'))

test('il Leader ha due facce con power diversi', () => {
  expect(leader.cardNo).toBe('FB11-001')
  expect(leader.cardType).toBe('LEADER')
  expect(leader.rarity).toBe('L')
  expect(leader.faces).toHaveLength(2)

  const front = leader.faces.find((f) => f.side === 'FRONT')!
  const back = leader.faces.find((f) => f.side === 'BACK')!
  expect(front.power).toBe(15000)
  expect(back.power).toBe(20000)
})

test('le skill sono separate per faccia e spezzate sui <br>', () => {
  const front = leader.faces.find((f) => f.side === 'FRONT')!
  const back = leader.faces.find((f) => f.side === 'BACK')!

  expect(front.skills).toHaveLength(2)
  expect(back.skills).toHaveLength(2)
  expect(front.skills[0]).toMatch(/^\[When Attacking\]/)
  expect(back.skills[1]).toMatch(/^\[Auto\]/)
  expect(front.skills[1]).not.toBe(back.skills[1])
})

test('il dettaglio espone l\'URL del fronte e quello del retro', () => {
  const perLato = Object.fromEntries(leader.images.map((i) => [i.side, i.sourceUrl]))

  expect(perLato.FRONT).toBe('https://www.dbs-cardgame.com/fw/images/cards/card/en/FB11-001_f.webp')
  expect(perLato.BACK).toBe('https://www.dbs-cardgame.com/fw/images/cards/card/en/FB11-001_b.webp')
})

test('anche una carta a faccia singola espone il proprio URL immagine', () => {
  // Markup diverso dai Leader: una sola <img> figlia diretta di .cardImage.
  expect(senzaCombo.images).toHaveLength(1)
  expect(senzaCombo.images[0]).toEqual({
    side: 'FRONT',
    sourceUrl: 'https://www.dbs-cardgame.com/fw/images/cards/card/en/FB11-002.webp',
  })
})

test('i traits sono separati per faccia', () => {
  const front = leader.faces.find((f) => f.side === 'FRONT')!
  expect(front.traits).toEqual(['Saiyan'])
})

test('un trattino diventa null, non zero', () => {
  expect(senzaCombo.faces[0].comboPower).toBeNull()
  expect(leader.faces[0].cost).toBeNull()
  expect(leader.faces[0].specifiedCost).toEqual([])
})

test('il combo power valorizzato viene letto come numero', () => {
  expect(conCombo.cardNo).toBe('FB11-020')
  expect(conCombo.faces[0].comboPower).toBe(5000)
  expect(conCombo.faces[0].cost).toBe(1)
})

test('il costo specificato è la lista delle icone colore', () => {
  expect(senzaCombo.faces[0].specifiedCost).toEqual(['R', 'R'])
  expect(senzaCombo.faces[0].color).toBe('Red')
  expect(senzaCombo.faces[0].traits.sort()).toEqual(['Earthling', 'Saiyan'])
})

test('una Energy Marker non ha rarità né colore e ha una sola faccia', () => {
  expect(energy.cardNo).toBe('E-01')
  expect(energy.cardType).toBe('ENERGY_MARKER')
  expect(energy.rarity).toBeNull()
  expect(energy.faces).toHaveLength(1)
  expect(energy.faces[0].color).toBeNull()
  expect(energy.faces[0].traits).toEqual([])
})

test('provenienza e prodotti sono due campi distinti', () => {
  expect(senzaCombo.obtainedFrom).toBe('BOOSTER PACK -BRIGHTNESS OF HOPE- [FB11]')
  expect(senzaCombo.products).toEqual(['BOOSTER PACK -BRIGHTNESS OF HOPE- [FB11]'])
  expect(energy.obtainedFrom).not.toBe(energy.products[0])
})
```

- [ ] **Step 2: Esegui il test e verifica che fallisca**

Run: `npx vitest run tests/scraper/detail.test.ts`
Expected: FAIL, modulo inesistente.

- [ ] **Step 3: Implementa `scripts/scraper/parsers/detail.ts`**

Struttura del DOM: `.cardNo`, `.rarity`, `.cardName.is-front`/`.is-back`, celle `.cardDataCell` con `<h6>` come etichetta e uno o due `.data`. Quando una cella ha `.data.is-front` e `.data.is-back` il valore è per faccia, altrimenti è condiviso fra le due.

```ts
import * as cheerio from 'cheerio'
import type { CheerioAPI } from 'cheerio'
import { BASE_URL } from '../http'
import type { CardSide } from './list'

export type CardTypeName = 'LEADER' | 'BATTLE' | 'EXTRA' | 'ENERGY_MARKER'

export type ParsedFace = {
  side: CardSide
  name: string
  color: string | null
  cost: number | null
  specifiedCost: string[]
  power: number | null
  comboPower: number | null
  skills: string[]
  traits: string[]
}

export type ParsedDetail = {
  cardNo: string
  rarity: string | null
  cardType: CardTypeName
  obtainedFrom: string | null
  products: string[]
  faces: ParsedFace[]
  images: { side: CardSide; sourceUrl: string }[]
}

const EMPTY = '-'

function clean(value: string): string | null {
  const t = value.replace(/\s+/g, ' ').trim()
  return t === '' || t === EMPTY ? null : t
}

function toNumber(value: string): number | null {
  const t = clean(value)
  if (t === null) return null
  // Togliamo SOLO i separatori delle migliaia. Una sostituzione cieca di
  // «tutto cio che non e cifra» fonderebbe un ipotetico "10 (nota 5)" in 105:
  // un numero sintatticamente valido e silenziosamente sbagliato, che nessun
  // controllo a valle potrebbe piu distinguere da un dato vero.
  const compact = t.replace(/[\s,\u00a0]/g, '')
  if (!/^-?\d+$/.test(compact)) return null
  return Number(compact)
}

/** Ritorna la cella `.cardDataCell` la cui <h6> corrisponde all'etichetta. */
function cell($: CheerioAPI, label: string) {
  return $('.cardDataCell')
    .filter((_, el) => $(el).find('h6').first().text().trim().toLowerCase() === label.toLowerCase())
    .first()
}

/** Valore di una cella per un lato: usa .is-front/.is-back se presenti, altrimenti il valore condiviso. */
function cellValue($: CheerioAPI, label: string, side: CardSide): string {
  const c = cell($, label)
  if (c.length === 0) return ''

  const sided = c.find(side === 'FRONT' ? '.data.is-front' : '.data.is-back')
  if (sided.length > 0) return sided.first().text()

  return c.find('.data').first().text()
}

function parseSkills($: CheerioAPI, side: CardSide): string[] {
  const c = cell($, 'Skills')
  if (c.length === 0) return []

  let node = c.find(side === 'FRONT' ? '.data.is-front' : '.data.is-back').first()
  if (node.length === 0) node = c.find('.data').first()
  if (node.length === 0) return []

  return node
    .html()
    ?.split(/<br\s*\/?>/i)
    .map((chunk) => cheerio.load(`<div>${chunk}</div>`)('div').text().replace(/\s+/g, ' ').trim())
    .filter((s) => s.length > 0 && s !== EMPTY) ?? []
}

function parseTraits($: CheerioAPI, side: CardSide): string[] {
  const raw = cellValue($, 'Special Traits', side)
  const t = clean(raw)
  if (t === null) return []
  return t
    .split('/')
    // Il sito alterna l'apostrofo dritto (U+0027) e quello tipografico (U+2019)
    // dentro lo STESSO nome di tratto. Senza normalizzare, un tratto diventa
    // due voci distinte in `Trait` e i filtri per tratto si spezzano in silenzio.
    .map((s) => s.replace(/\u2019/g, "'").trim())
    .filter((s) => s.length > 0)
}

function parseSpecifiedCost($: CheerioAPI, side: CardSide): string[] {
  const c = cell($, 'Specified cost')
  if (c.length === 0) return []
  // Stessa disciplina degli altri campi: se la cella distingue le facce
  // leggiamo solo quella richiesta, altrimenti il valore e condiviso.
  // Senza questo, due facce riceverebbero la concatenazione di entrambe.
  const sided = c.find(side === 'FRONT' ? '.data.is-front' : '.data.is-back')
  const scope = sided.length > 0 ? sided.first() : c
  return scope.find('span.costIcon').map((_, el) => $(el).text().trim()).get().filter((s) => s.length > 0)
}

function parseFace($: CheerioAPI, side: CardSide): ParsedFace {
  const nameNode = $(side === 'FRONT' ? '.cardName.is-front' : '.cardName.is-back').first()
  const name = (nameNode.length > 0 ? nameNode : $('.cardName').first()).text().replace(/\s+/g, ' ').trim()

  const colorNode = cell($, 'Color').find('.colValue').first()
  // Il sito esprime l'assenza di colore in due modi insieme: il testo e `-`
  // ma l'attributo vale `no-color`. Preferiamo l'attributo perche e stabile
  // e leggibile a macchina, quindi va normalizzato anche quel sentinella.
  const rawColor = clean(colorNode.attr('data-color') ?? colorNode.text())
  const color = rawColor === 'no-color' ? null : rawColor

  return {
    side,
    name,
    color,
    cost: toNumber(cellValue($, 'Cost', side)),
    specifiedCost: parseSpecifiedCost($, side),
    power: toNumber(cellValue($, 'Power', side)),
    comboPower: toNumber(cellValue($, 'Combo power', side)),
    skills: parseSkills($, side),
    traits: parseTraits($, side),
  }
}

function toCardType(raw: string | null): CardTypeName {
  switch ((raw ?? '').toUpperCase()) {
    case 'LEADER':
      return 'LEADER'
    case 'BATTLE':
      return 'BATTLE'
    case 'EXTRA':
      return 'EXTRA'
    case 'ENERGY MARKER':
      return 'ENERGY_MARKER'
    default:
      throw new Error(`tipo carta sconosciuto: ${raw}`)
  }
}

export function parseCardDetail(html: string): ParsedDetail {
  const $ = cheerio.load(html)

  const cardNo = $('.cardNo').first().text().trim()
  if (cardNo === '') throw new Error('pagina di dettaglio senza codice carta')

  const cardType = toCardType(clean(cell($, 'Card type').find('.data').first().text()))

  const images: { side: CardSide; sourceUrl: string }[] = []
  // Il markup ha due forme: i Leader annidano fronte e retro in .cardImageImg,
  // le altre carte hanno una sola <img> figlia diretta di .cardImage. Leggere
  // solo la prima forma lascerebbe senza immagine ogni carta a faccia singola.
  const front =
    $('.cardImageImg.img-front img').attr('src') ?? $('.cardImage > img').first().attr('src')
  const back = $('.cardImageImg.img-back img').attr('src')
  if (front) images.push({ side: 'FRONT', sourceUrl: new URL(front, BASE_URL).toString() })
  if (back) images.push({ side: 'BACK', sourceUrl: new URL(back, BASE_URL).toString() })

  const isDoubleSided = images.some((i) => i.side === 'BACK')
  const faces: ParsedFace[] = isDoubleSided
    ? [parseFace($, 'FRONT'), parseFace($, 'BACK')]
    : [parseFace($, 'FRONT')]

  const products = $('.informationCol .productName')
    .map((_, el) => $(el).text().replace(/\s+/g, ' ').trim())
    .get()
    .filter((s) => s.length > 0)

  return {
    cardNo,
    rarity: clean($('.rarity').first().text()),
    cardType,
    obtainedFrom: clean(cell($, 'Where to get it').find('.data').first().text()),
    products: [...new Set(products)],
    faces,
    images,
  }
}
```

- [ ] **Step 4: Esegui i test**

Run: `npx vitest run tests/scraper/detail.test.ts`
Expected: 9 test passati.

- [ ] **Step 5: Esegui tutta la suite**

Run: `npm test`
Expected: tutti i test dei task 2-6 passati.

---

### Task 7: Ingestione dei set e delle carte

**Files:**
- Create: `scripts/scraper/ingest-sets.ts`, `scripts/scraper/ingest-cards.ts`, `tests/scraper/ingest.test.ts`
- Modify: `package.json`

**Interfaces:**
- Consumes: `parseSets`, `parseCardList`, `fetchHtml`, `mapLimit`, `prisma`
- Produces:
  - `ingestSets(opts?: { cacheDir?: string }): Promise<number>` — numero di set salvati
  - `resolveSetCode(cardNo: string, foundInSetCode: string, knownCodes: Set<string>): string`
  - `ingestCards(opts?: { cacheDir?: string }): Promise<{ cards: number; images: number }>`

- [ ] **Step 1: Scrivi il test che fallisce**

`tests/scraper/ingest.test.ts`. La regola dei conflitti è pura e si testa senza rete; l'idempotenza si testa sul DB.

```ts
import { afterAll, beforeEach, expect, test } from 'vitest'
import { prisma } from '@/lib/prisma'
import { resolveSetCode } from '../../scripts/scraper/ingest-cards'

const codici = new Set(['FB01', 'FB11', 'FS01', 'SB01', 'ST01', 'PROMO', 'EVENT'])

/**
 * Rete di sicurezza: se il cablaggio dell'ambiente dovesse mai rompersi, questi
 * test cancellerebbero il catalogo di sviluppo. Meglio fallire rumorosamente.
 */
function assertTestDatabase() {
  const url = process.env.DATABASE_URL ?? ''
  if (!url.includes('dbztcg_test')) {
    throw new Error(
      `I test svuotano il database, ma DATABASE_URL punta a "${url || '(non impostata)'}", ` +
        'che non e quello di test. Mi fermo invece di cancellare il catalogo.',
    )
  }
}

async function reset() {
  assertTestDatabase()
  await prisma.faceTrait.deleteMany()
  await prisma.cardProduct.deleteMany()
  await prisma.cardImage.deleteMany()
  await prisma.cardFace.deleteMany()
  await prisma.card.deleteMany()
  await prisma.trait.deleteMany()
  await prisma.product.deleteMany()
  await prisma.set.deleteMany()
}

beforeEach(reset)
afterAll(async () => {
  await reset()
  await prisma.$disconnect()
})

test('una carta trovata in Promo resta assegnata al set del suo prefisso', () => {
  expect(resolveSetCode('FB01-004', 'PROMO', codici)).toBe('FB01')
})

test('una carta senza prefisso corrispondente resta nel set dove è stata trovata', () => {
  expect(resolveSetCode('E-01', 'PROMO', codici)).toBe('PROMO')
  expect(resolveSetCode('FP-01', 'PROMO', codici)).toBe('PROMO')
})

test('una carta trovata nel proprio set resta lì', () => {
  expect(resolveSetCode('FB11-001', 'FB11', codici)).toBe('FB11')
})

test('rieseguire l\'upsert non duplica righe', async () => {
  const set = await prisma.set.create({
    data: { code: 'FB01', name: 'Awakened Pulse', type: 'BOOSTER', officialCategoryId: 583001 },
  })

  for (let i = 0; i < 2; i++) {
    await prisma.card.upsert({
      where: { cardNo: 'FB01-001' },
      create: { cardNo: 'FB01-001', setId: set.id, cardType: 'LEADER' },
      update: { setId: set.id, cardType: 'LEADER' },
    })
    await prisma.cardImage.upsert({
      where: { cardId_side_variant: { cardId: (await prisma.card.findUniqueOrThrow({ where: { cardNo: 'FB01-001' } })).id, side: 'FRONT', variant: '' } },
      create: {
        cardId: (await prisma.card.findUniqueOrThrow({ where: { cardNo: 'FB01-001' } })).id,
        side: 'FRONT',
        variant: '',
        sourceUrl: 'https://example.test/a.webp',
      },
      update: { sourceUrl: 'https://example.test/a.webp' },
    })
  }

  expect(await prisma.card.count()).toBe(1)
  expect(await prisma.cardImage.count()).toBe(1)
})
```

- [ ] **Step 2: Esegui il test e verifica che fallisca**

Run: `npx vitest run tests/scraper/ingest.test.ts`
Expected: FAIL, `resolveSetCode` non esiste.

- [ ] **Step 3: Implementa `scripts/scraper/ingest-sets.ts`**

```ts
import { prisma } from '../../src/lib/prisma'
import { BASE_URL, fetchHtml } from './http'
import { parseSets } from './parsers/sets'

export async function ingestSets(opts: { cacheDir?: string } = {}): Promise<number> {
  const html = await fetchHtml(BASE_URL, { cacheDir: opts.cacheDir })
  const sets = parseSets(html)

  for (const s of sets) {
    await prisma.set.upsert({
      where: { officialCategoryId: s.officialCategoryId },
      create: s,
      update: { code: s.code, name: s.name, type: s.type },
    })
  }

  return sets.length
}

if (process.argv[1]?.endsWith('ingest-sets.ts')) {
  ingestSets()
    .then((n) => {
      console.log(`set salvati: ${n}`)
      return prisma.$disconnect()
    })
    .catch(async (err) => {
      console.error(err)
      await prisma.$disconnect()
      process.exit(1)
    })
}
```

- [ ] **Step 4: Implementa `scripts/scraper/ingest-cards.ts`**

Una carta viene creata una sola volta, nel set indicato dal prefisso del codice. Le altre categorie in cui compare aggiungono solo immagini.

```ts
import { prisma } from '../../src/lib/prisma'
import { BASE_URL, fetchHtml, mapLimit, MAX_CONCURRENCY } from './http'
import { parseCardList } from './parsers/list'

export function resolveSetCode(cardNo: string, foundInSetCode: string, knownCodes: Set<string>): string {
  const prefix = cardNo.split('-')[0]
  return knownCodes.has(prefix) ? prefix : foundInSetCode
}

function listUrl(officialCategoryId: number): string {
  return `${BASE_URL}?search=true&category%5B0%5D=${officialCategoryId}`
}

export async function ingestCards(
  opts: { cacheDir?: string } = {},
): Promise<{ cards: number; images: number; anomalie: { setCode: string; motivo: string }[] }> {
  const sets = await prisma.set.findMany()
  if (sets.length === 0) throw new Error('nessun set nel database: esegui prima ingest-sets')

  const knownCodes = new Set(sets.map((s) => s.code))
  const idByCode = new Map(sets.map((s) => [s.code, s.id]))

  let cards = 0
  let images = 0

  const anomalie: { setCode: string; motivo: string }[] = []

  const liste = await mapLimit(sets, MAX_CONCURRENCY, async (set) => {
    try {
      return {
        set,
        parsed: parseCardList(await fetchHtml(listUrl(set.officialCategoryId), { cacheDir: opts.cacheDir })),
      }
    } catch (err) {
      // Un set illeggibile non deve far perdere gli altri 27. `mapLimit` e
      // all-or-nothing, e `parseCardList` solleva sull'INTERA pagina se una
      // sola voce ha un nome file inatteso: senza questo catch, una carta
      // anomala in FB07 cancellerebbe il lavoro su tutti gli altri set.
      anomalie.push({ setCode: set.code, motivo: err instanceof Error ? err.message : String(err) })
      return null
    }
  })

  for (const voce of liste) {
    if (voce === null) continue
    const { set, parsed } = voce
    await prisma.set.update({
      where: { id: set.id },
      data: { expectedCardCount: parsed.expectedCount },
    })

    for (const entry of parsed.entries) {
      const setCode = resolveSetCode(entry.cardNo, set.code, knownCodes)
      const setId = idByCode.get(setCode)!

      const card = await prisma.card.upsert({
        where: { cardNo: entry.cardNo },
        create: { cardNo: entry.cardNo, setId, cardType: 'BATTLE' },
        update: {},
      })
      cards++

      await prisma.cardImage.upsert({
        where: { cardId_side_variant: { cardId: card.id, side: entry.side, variant: entry.variant } },
        create: { cardId: card.id, side: entry.side, variant: entry.variant, sourceUrl: entry.sourceUrl },
        update: { sourceUrl: entry.sourceUrl },
      })
      images++
    }
  }

  if (anomalie.length > 0) {
    console.warn(`\n${anomalie.length} set non elaborati:`)
    for (const a of anomalie) console.warn(`  ${a.setCode}: ${a.motivo}`)
  }

  return { cards, images, anomalie }
}

if (process.argv[1]?.endsWith('ingest-cards.ts')) {
  ingestCards()
    .then(async (r) => {
      console.log(`voci carta elaborate: ${r.cards}, immagini registrate: ${r.images}`)
      await prisma.$disconnect()
    })
    .catch(async (err) => {
      console.error(err)
      await prisma.$disconnect()
      process.exit(1)
    })
}
```

`cardType: 'BATTLE'` è un segnaposto strutturale obbligatorio perché la colonna è NOT NULL e la lista non espone il tipo. Il Task 8 lo corregge con il valore reale letto dal dettaglio; `update: {}` garantisce che una riesecuzione non sovrascriva il tipo già corretto.

- [ ] **Step 5: Aggiungi gli script a `package.json`**

```json
{
  "scripts": {
    "ingest:sets": "tsx scripts/scraper/ingest-sets.ts",
    "ingest:cards": "tsx scripts/scraper/ingest-cards.ts"
  }
}
```

- [ ] **Step 6: Esegui i test**

Run: `npx vitest run tests/scraper/ingest.test.ts`
Expected: 4 test passati.

- [ ] **Step 7: Esegui l'ingestione reale**

```bash
npm run ingest:sets
npm run ingest:cards
```

Expected: 28 set salvati; alcune migliaia di voci carta. La prima esecuzione impiega qualche minuto e riempie `.cache/`.

- [ ] **Step 8: Verifica l'idempotenza sul campo**

```bash
npm run ingest:cards
docker compose exec -T db psql -U dbztcg -d dbztcg -c 'SELECT count(*) FROM "Card";' -c 'SELECT count(*) FROM "CardImage";'
```

Expected: i due conteggi sono identici a quelli della prima esecuzione. Se sono raddoppiati, l'upsert non sta usando la chiave naturale.

---

### Task 8: Ingestione dei dettagli

**Files:**
- Create: `scripts/scraper/ingest-details.ts`
- Modify: `package.json`, `tests/scraper/ingest.test.ts`

**Interfaces:**
- Consumes: `parseCardDetail`, `fetchHtml`, `mapLimit`, `prisma`
- Produces: `ingestDetails(opts?: { cacheDir?: string }): Promise<{ cards: number; faces: number }>`

- [ ] **Step 1: Aggiungi il test dell'idempotenza delle facce**

In coda a `tests/scraper/ingest.test.ts`:

```ts
test('rieseguire l\'upsert di una faccia non ne crea una seconda', async () => {
  const set = await prisma.set.create({
    data: { code: 'FB11', name: 'Brightness of Hope', type: 'BOOSTER', officialCategoryId: 583011 },
  })
  const card = await prisma.card.create({
    data: { cardNo: 'FB11-001', setId: set.id, cardType: 'LEADER' },
  })

  for (const power of [15000, 16000]) {
    await prisma.cardFace.upsert({
      where: { cardId_side: { cardId: card.id, side: 'FRONT' } },
      create: { cardId: card.id, side: 'FRONT', name: 'Son Goku', power, specifiedCost: [], skills: [] },
      update: { name: 'Son Goku', power, specifiedCost: [], skills: [] },
    })
  }

  const faces = await prisma.cardFace.findMany()
  expect(faces).toHaveLength(1)
  expect(faces[0].power).toBe(16000)
})
```

- [ ] **Step 2: Esegui il test e verifica che passi**

Run: `npx vitest run tests/scraper/ingest.test.ts`
Expected: PASS. Questo test verifica un vincolo dello schema già esistente, quindi passa subito: serve a bloccare una regressione futura sulla chiave `@@unique([cardId, side])`.

- [ ] **Step 3: Implementa `scripts/scraper/ingest-details.ts`**

Per ogni codice si scarica il dettaglio una volta. Per le sole carte a doppia faccia si ripete la richiesta con `&p=<variante>` per ciascuna variante già nota dalla lista: è l'unico modo per ottenere l'URL del retro alt-art senza costruirlo.

```ts
import { prisma } from '../../src/lib/prisma'
import { BASE_URL, fetchHtml, mapLimit, MAX_CONCURRENCY } from './http'
import { parseCardDetail } from './parsers/detail'

/**
 * `upsert` non e atomico fra worker concorrenti. Due carte elaborate insieme
 * che introducono lo stesso trait o prodotto fanno perdere la corsa a una
 * delle due, che riceve P2002. A quel punto il record ESISTE: basta rileggerlo.
 * Senza questo, l'eccezione risale al try/catch per carta e scarta l'INTERA
 * carta — non solo il tratto — lasciandola senza facce, prodotti ne immagini.
 */
async function trovaOCrea<T>(crea: () => Promise<T>, rileggi: () => Promise<T>): Promise<T> {
  try {
    return await crea()
  } catch (err) {
    if ((err as { code?: string }).code === 'P2002') return await rileggi()
    throw err
  }
}

function detailUrl(cardNo: string, variant = ''): string {
  const suffix = variant === '' ? '' : `&p=${variant}`
  return `${BASE_URL}detail.php?card_no=${encodeURIComponent(cardNo)}${suffix}`
}

export async function ingestDetails(opts: { cacheDir?: string } = {}): Promise<{ cards: number; faces: number }> {
  const cards = await prisma.card.findMany({
    select: { id: true, cardNo: true, images: { select: { variant: true, side: true } } },
    orderBy: { cardNo: 'asc' },
  })

  let faces = 0
  const anomalie: { cardNo: string; motivo: string }[] = []

  await mapLimit(cards, MAX_CONCURRENCY, async (card) => {
   try {
    const detail = parseCardDetail(await fetchHtml(detailUrl(card.cardNo), { cacheDir: opts.cacheDir }))

    await prisma.card.update({
      where: { id: card.id },
      data: { rarity: detail.rarity, cardType: detail.cardType, obtainedFrom: detail.obtainedFrom },
    })

    for (const face of detail.faces) {
      const saved = await prisma.cardFace.upsert({
        where: { cardId_side: { cardId: card.id, side: face.side } },
        create: {
          cardId: card.id,
          side: face.side,
          name: face.name,
          color: face.color,
          cost: face.cost,
          specifiedCost: face.specifiedCost,
          power: face.power,
          comboPower: face.comboPower,
          skills: face.skills,
        },
        update: {
          name: face.name,
          color: face.color,
          cost: face.cost,
          specifiedCost: face.specifiedCost,
          power: face.power,
          comboPower: face.comboPower,
          skills: face.skills,
        },
      })
      faces++

      await prisma.faceTrait.deleteMany({ where: { faceId: saved.id } })
      for (const name of face.traits) {
        const trait = await trovaOCrea(() => prisma.trait.upsert({ where: { name }, create: { name }, update: {} }),
                                       () => prisma.trait.findUniqueOrThrow({ where: { name } }))
        await prisma.faceTrait.create({ data: { faceId: saved.id, traitId: trait.id } })
      }
    }

    for (const name of detail.products) {
      const product = await trovaOCrea(() => prisma.product.upsert({ where: { name }, create: { name }, update: {} }),
                                       () => prisma.product.findUniqueOrThrow({ where: { name } }))
      await prisma.cardProduct.upsert({
        where: { cardId_productId: { cardId: card.id, productId: product.id } },
        create: { cardId: card.id, productId: product.id },
        update: {},
      })
    }

    // Immagini del dettaglio: il fronte conferma la lista, il retro esiste solo qui.
    for (const img of detail.images) {
      await prisma.cardImage.upsert({
        where: { cardId_side_variant: { cardId: card.id, side: img.side, variant: '' } },
        create: { cardId: card.id, side: img.side, variant: '', sourceUrl: img.sourceUrl },
        update: { sourceUrl: img.sourceUrl },
      })
    }

    // Retro delle varianti alt-art: solo per le carte a doppia faccia.
    const isDoubleSided = detail.images.some((i) => i.side === 'BACK')
    if (!isDoubleSided) return

    const varianti = [...new Set(card.images.map((i) => i.variant))].filter((v) => v !== '')
    for (const variant of varianti) {
      const variantDetail = parseCardDetail(
        await fetchHtml(detailUrl(card.cardNo, variant), { cacheDir: opts.cacheDir }),
      )
      for (const img of variantDetail.images) {
        await prisma.cardImage.upsert({
          where: { cardId_side_variant: { cardId: card.id, side: img.side, variant } },
          create: { cardId: card.id, side: img.side, variant, sourceUrl: img.sourceUrl },
          update: { sourceUrl: img.sourceUrl },
        })
      }
    }
   } catch (err) {
    // Una singola carta anomala non deve far perdere il lavoro di tutte le
    // altre. `mapLimit` e all-or-nothing: senza questo catch, un tipo di
    // carta mai visto prima aborterebbe l'intera ingestione di ~2.500 carte
    // sollevando da `toCardType`. Meglio finire, e dire cosa non ha funzionato.
    anomalie.push({ cardNo: card.cardNo, motivo: err instanceof Error ? err.message : String(err) })
   }
  })

  return { cards: cards.length, faces, anomalie }
}

if (process.argv[1]?.endsWith('ingest-details.ts')) {
  ingestDetails()
    .then(async (r) => {
      console.log(`carte aggiornate: ${r.cards}, facce salvate: ${r.faces}`)
      if (r.anomalie.length > 0) {
        console.warn(`\n${r.anomalie.length} carte non elaborate:`)
        for (const a of r.anomalie) console.warn(`  ${a.cardNo}: ${a.motivo}`)
      }
      await prisma.$disconnect()
    })
    .catch(async (err) => {
      console.error(err)
      await prisma.$disconnect()
      process.exit(1)
    })
}
```

- [ ] **Step 4: Aggiungi lo script a `package.json`**

```json
{ "scripts": { "ingest:details": "tsx scripts/scraper/ingest-details.ts" } }
```

- [ ] **Step 5: Esegui l'ingestione dei dettagli**

Run: `npm run ingest:details`
Expected: alcune migliaia di carte aggiornate. È il passo più lungo: qualche decina di minuti alla prima esecuzione, quasi istantaneo alla seconda grazie alla cache.

- [ ] **Step 6: Verifica i dati sul campo**

```bash
docker compose exec -T db psql -U dbztcg -d dbztcg \
  -c 'SELECT "cardType", count(*) FROM "Card" GROUP BY 1 ORDER BY 2 DESC;' \
  -c 'SELECT count(*) FROM "CardFace" WHERE side = '"'"'BACK'"'"';' \
  -c 'SELECT count(*) FROM "CardImage" WHERE side = '"'"'BACK'"'"';' \
  -c 'SELECT count(*) FROM "Trait";'
```

Expected: i quattro tipi di carta rappresentati; il numero di facce BACK coincide con il numero di Leader; le immagini BACK sono almeno quante le facce BACK; i traits sono qualche decina.

---

### Task 9: Download delle immagini e script di verifica

**Files:**
- Create: `scripts/scraper/download-images.ts`, `scripts/scraper/verify.ts`
- Modify: `package.json`

**Interfaces:**
- Consumes: `mapLimit`, `prisma`
- Produces:
  - `localPathFor(sourceUrl: string): string` — percorso pubblico, es. `/cards/FB01-001_f.webp`
  - `downloadImages(): Promise<{ scaricate: number; saltate: number }>`
  - `type SetReport = { code: string; dichiarato: number | null; voci: number; presenti: number; mancanti: string[] }`
  - `verify(): Promise<SetReport[]>`

- [ ] **Step 1: Implementa `scripts/scraper/download-images.ts`**

Scarica solo i file assenti dal disco: rieseguirlo dopo un'interruzione riprende da dove si era fermato.

> **Politica sulle immagini — non ricodificare l'archivio.** I file originali
> sono gia WebP a 600x838, circa 90 KB l'uno. Ricomprimerli guadagnerebbe poco
> e degraderebbe il testo delle skill stampato sulla carta, che e proprio il
> dettaglio fine che una ricompressione lossy rovina per prima. L'archivio su
> disco resta quindi **identico alla fonte**; l'ottimizzazione avviene al
> momento di servire le immagini (Task 10), dove l'ottimizzatore di Next le
> ridimensiona e le riconverte in AVIF su richiesta, con cache persistente.
> In griglia una carta occupa circa 200 px di larghezza: ridimensionare da 600
> px e li che si recupera la banda, non nel comprimere piu forte l'originale.

```ts
import { access, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { prisma } from '../../src/lib/prisma'
import { mapLimit, MAX_CONCURRENCY, USER_AGENT } from './http'

const PUBLIC_DIR = join('public', 'cards')

export function localPathFor(sourceUrl: string): string {
  const fileName = sourceUrl.split('/').pop()
  if (!fileName) throw new Error(`URL immagine non valido: ${sourceUrl}`)
  return `/cards/${fileName}`
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

export async function downloadImages(): Promise<{ scaricate: number; saltate: number }> {
  await mkdir(PUBLIC_DIR, { recursive: true })

  const images = await prisma.cardImage.findMany({ select: { id: true, sourceUrl: true } })

  let scaricate = 0
  let saltate = 0

  await mapLimit(images, MAX_CONCURRENCY, async (img) => {
    const publicPath = localPathFor(img.sourceUrl)
    const diskPath = join('public', publicPath.replace(/^\//, ''))

    if (await exists(diskPath)) {
      await prisma.cardImage.update({ where: { id: img.id }, data: { localPath: publicPath } })
      saltate++
      return
    }

    const res = await fetch(img.sourceUrl, { headers: { 'user-agent': USER_AGENT } })
    if (!res.ok) {
      console.warn(`immagine non scaricata (HTTP ${res.status}): ${img.sourceUrl}`)
      return
    }

    await writeFile(diskPath, Buffer.from(await res.arrayBuffer()))
    await prisma.cardImage.update({ where: { id: img.id }, data: { localPath: publicPath } })
    scaricate++
  })

  return { scaricate, saltate }
}if (process.argv[1]?.endsWith('download-images.ts')) {
  downloadImages()
    .then(async (r) => {
      console.log(`immagini scaricate: ${r.scaricate}, già presenti: ${r.saltate}`)
      await prisma.$disconnect()
    })
    .catch(async (err) => {
      console.error(err)
      await prisma.$disconnect()
      process.exit(1)
    })
}
```

- [ ] **Step 2: Implementa `scripts/scraper/verify.ts`**

Questo è il controllo che rende dimostrabile «ci sono tutte le carte», ed è l'unico passo che può smentire l'affermazione invece di ripeterla.

Il confronto non può essere «conteggio dichiarato dal set contro carte assegnate a quel set»: la regola dei conflitti assegna le carte al set del loro prefisso, quindi delle 731 voci elencate sotto Promotion Card quasi nessuna resta assegnata a PROMO. Un confronto del genere segnalerebbe un falso allarme proprio sul set più grande.

Il controllo corretto riparte dalle liste: per ogni set si ri-parsifica la sua pagina (dalla cache, quindi senza traffico di rete) e si verifica che **ogni singola voce** esista nel database come `CardImage`, ovunque la sua carta sia stata assegnata. In più confronta il numero di voci estratte con il conteggio dichiarato dal sito, così un bug del parser che perde righe emerge invece di passare inosservato.

```ts
import { access } from 'node:fs/promises'
import { join } from 'node:path'
import { prisma } from '../../src/lib/prisma'
import { BASE_URL, fetchHtml } from './http'
import { parseCardList } from './parsers/list'

export type SetReport = {
  code: string
  dichiarato: number | null
  voci: number
  presenti: number
  mancanti: string[]
}

function listUrl(officialCategoryId: number): string {
  return `${BASE_URL}?search=true&category%5B0%5D=${officialCategoryId}`
}

/** Carte presenti in lista ma prive di dati di dettaglio (pagina senza codice). */
export async function carteSenzaDettaglio(): Promise<string[]> {
  const orfane = await prisma.card.findMany({
    where: { faces: { none: {} } },
    select: { cardNo: true },
    orderBy: { cardNo: 'asc' },
  })
  return orfane.map((c) => c.cardNo)
}

/**
 * Il controllo di completezza deve arrivare fino al FILE, non fermarsi alla
 * riga. Un download fallito lascia `localPath` a null e la riga intatta:
 * fermandosi al database, un catalogo con mille immagini mancanti risulterebbe
 * completo.
 */
export async function verificaImmagini(): Promise<{ senzaPercorso: number; assentiSuDisco: string[] }> {
  const senzaPercorso = await prisma.cardImage.count({ where: { localPath: null } })
  const conPercorso = await prisma.cardImage.findMany({
    where: { localPath: { not: null } },
    select: { localPath: true },
  })

  const assentiSuDisco: string[] = []
  for (const i of conPercorso) {
    try {
      await access(join('public', i.localPath!.replace(/^\//, '')))
    } catch {
      assentiSuDisco.push(i.localPath!)
    }
  }

  return { senzaPercorso, assentiSuDisco }
}

export async function verify(): Promise<SetReport[]> {
  const sets = await prisma.set.findMany({ orderBy: { code: 'asc' } })
  const report: SetReport[] = []

  for (const set of sets) {
    const parsed = parseCardList(await fetchHtml(listUrl(set.officialCategoryId)))
    const mancanti: string[] = []

    for (const entry of parsed.entries) {
      const trovata = await prisma.cardImage.findFirst({
        where: { side: entry.side, variant: entry.variant, card: { cardNo: entry.cardNo } },
        select: { id: true },
      })
      if (!trovata) mancanti.push(`${entry.cardNo}${entry.variant}`)
    }

    report.push({
      code: set.code,
      dichiarato: parsed.expectedCount,
      voci: parsed.entries.length,
      presenti: parsed.entries.length - mancanti.length,
      mancanti,
    })
  }

  return report
}

if (process.argv[1]?.endsWith('verify.ts')) {
  verify()
    .then(async (righe) => {
      for (const r of righe) {
        const parserOk = r.dichiarato === null || r.dichiarato === r.voci
        // Un set che il sito rifiuta di elencare (Release Event Pack) non e
        // «ok»: e non verificabile. Distinguerlo evita di spacciare per
        // completo cio che non e stato nemmeno possibile leggere.
        const nonEnumerabile = r.dichiarato === null && r.voci === 0
        const stato = nonEnumerabile ? 'SKIP' : r.mancanti.length === 0 && parserOk ? 'ok  ' : 'DIFF'
        console.log(
          `${stato} ${r.code.padEnd(6)} dichiarate=${r.dichiarato ?? '-'} estratte=${r.voci} nel DB=${r.presenti}`,
        )
        if (!parserOk) {
          console.log(`     il parser ha estratto ${r.voci} voci su ${r.dichiarato} dichiarate`)
        }
        if (r.mancanti.length > 0) {
          const esempi = r.mancanti.slice(0, 5).join(', ')
          console.log(`     assenti dal DB: ${esempi}${r.mancanti.length > 5 ? ` e altre ${r.mancanti.length - 5}` : ''}`)
        }
      }

      // Una carta senza alcuna faccia non ha dati di gioco: il sito serve per
      // lei un template vuoto. Conserva il `cardType` segnaposto, che NON e un
      // dato vero — va dichiarato, non lasciato passare per una carta normale.
      const immagini = await verificaImmagini()
      if (immagini.senzaPercorso > 0 || immagini.assentiSuDisco.length > 0) {
        console.warn(
          `\nIMMAGINI INCOMPLETE: ${immagini.senzaPercorso} righe senza percorso locale, ` +
            `${immagini.assentiSuDisco.length} file dichiarati ma assenti su disco.`,
        )
      } else {
        console.log('\nTutte le immagini sono scaricate e presenti su disco.')
      }

      const senzaDettaglio = await carteSenzaDettaglio()
      if (senzaDettaglio.length > 0) {
        console.log(
          `\n${senzaDettaglio.length} carte senza dati di dettaglio ` +
            `(pagina vuota sul sito, tipo segnaposto non attendibile): ${senzaDettaglio.join(', ')}`,
        )
      }

      const problemi = righe.filter(
        (r) => r.mancanti.length > 0 || (r.dichiarato !== null && r.dichiarato !== r.voci),
      )
      const immaginiIncomplete = immagini.senzaPercorso > 0 || immagini.assentiSuDisco.length > 0
      console.log(
        problemi.length === 0
          ? '\nOgni voce di ogni lista ufficiale è presente nel database.'
          : `\n${problemi.length} set con problemi.`,
      )

      await prisma.$disconnect()
      if (problemi.length > 0 || immaginiIncomplete) process.exit(1)
    })
    .catch(async (err) => {
      console.error(err)
      await prisma.$disconnect()
      process.exit(1)
    })
}
```

- [ ] **Step 3: Aggiungi gli script a `package.json`**

```json
{
  "scripts": {
    "ingest:images": "tsx scripts/scraper/download-images.ts",
    "verify": "tsx scripts/scraper/verify.ts",
    "ingest": "npm run ingest:sets && npm run ingest:cards && npm run ingest:details && npm run ingest:images && npm run verify"
  }
}
```

- [ ] **Step 4: Scarica le immagini**

Run: `npm run ingest:images`
Expected: alcune migliaia di file in `public/cards/`, circa 300 MB. Richiede parecchi minuti.

- [ ] **Step 5: Esegui la verifica**

Run: `npm run verify`
Expected: ogni set stampato con `ok` e il messaggio «Ogni voce di ogni lista ufficiale è presente nel database.»

Come leggere un `DIFF`:
- **estratte diverse da dichiarate** → il parser delle liste perde righe: è un bug del Task 5, non un problema di ingestione.
- **nel DB inferiore a estratte** → l'ingestione è incompleta: rilancia `npm run ingest:cards`.

- [ ] **Step 6: Verifica il peso su disco**

```bash
du -sh public/cards .cache
ls public/cards | wc -l
```

Expected: `public/cards` intorno ai 300 MB, con un numero di file pari alle righe `CardImage`.

---

### Task 10: Catalogo alimentato dal database

**Files:**
- Create: `src/lib/queries/cards.ts`, `src/app/espansioni/[code]/page.tsx`, `src/components/SetSelector.tsx`, `src/components/CardGrid.tsx`, `src/components/CardTile.tsx`
- Modify: `src/app/page.tsx`

**Interfaces:**
- Consumes: `prisma`, i modelli del Task 2
- Produces:
  - `listSets(): Promise<{ code: string; name: string; type: SetType }[]>`
  - `getSetWithCards(code: string)` — il set con carte, faccia FRONT e immagini FRONT, oppure `null`

- [ ] **Step 0: Configura l'ottimizzatore immagini in `next.config.ts`**

Questa e l'ottimizzazione che conta: gli originali restano intatti su disco e
Next serve varianti ridimensionate e riconvertite. Una pagina da ~160 carte
passa da circa 15 MB di originali a pochi MB di AVIF in miniatura.

```ts
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  images: {
    // AVIF per primo: a parita di resa e sensibilmente piu piccolo del WebP.
    // Il browser che non lo supporta ricade su WebP.
    formats: ['image/avif', 'image/webp'],
    // Larghezze realmente usate dalla griglia. Senza questo elenco Next
    // genererebbe varianti molto piu grandi del necessario.
    imageSizes: [96, 128, 200, 256, 320, 420],
    deviceSizes: [640, 828, 1080, 1200],
    // Un file scaricato non cambia mai: la variante ottimizzata puo essere
    // memorizzata per sempre, cosi il costo di conversione e una tantum.
    minimumCacheTTL: 31536000,
    // Next 16 accetta solo le qualita dichiarate qui (default: 75) e avvisa a
    // OGNI richiesta per quelle non elencate. La griglia chiede 70; teniamo
    // anche 75 perche e il default di <Image> quando la prop viene omessa.
    qualities: [70, 75],
  },
}

export default nextConfig
```

`sharp` e gia presente fra le dipendenze (verificato: 0.35.4), quindi
l'ottimizzatore funziona senza installazioni aggiuntive.

- [ ] **Step 1: Implementa `src/lib/queries/cards.ts`**

```ts
import { prisma } from '@/lib/prisma'

export async function listSets() {
  return prisma.set.findMany({
    orderBy: [{ type: 'asc' }, { code: 'asc' }],
    select: { code: true, name: true, type: true },
  })
}

/**
 * Ordina i codici carta in modo NATURALE: `E-9` prima di `E-10`, non dopo
 * `E-100`. I codici non sono zero-padded, quindi l'ordinamento per stringa
 * del database mescola i numeri a due e tre cifre gia dalla seconda riga
 * della griglia.
 */
export function confrontaCardNo(a: string, b: string): number {
  const ma = a.match(/^(.*?)(\d+)$/)
  const mb = b.match(/^(.*?)(\d+)$/)
  if (!ma || !mb) return a.localeCompare(b)
  if (ma[1] !== mb[1]) return ma[1].localeCompare(mb[1])
  return Number(ma[2]) - Number(mb[2])
}

export async function getSetWithCards(code: string) {
  const set = await prisma.set.findUnique({
    where: { code: code.toUpperCase() },
    include: {
      cards: {
        include: {
          faces: { where: { side: 'FRONT' } },
          images: { where: { side: 'FRONT' }, orderBy: { variant: 'asc' } },
        },
      },
    },
  })

  if (!set) return null
  // L'ordinamento naturale non e esprimibile nella query: si applica qui.
  return { ...set, cards: [...set.cards].sort((a, b) => confrontaCardNo(a.cardNo, b.cardNo)) }
}

export type SetWithCards = NonNullable<Awaited<ReturnType<typeof getSetWithCards>>>
export type CardWithFace = SetWithCards['cards'][number]
```

- [ ] **Step 2: Implementa `src/components/CardTile.tsx`**

Il rapporto 63×88 mm di una carta è mantenuto dal contenitore, così `next/image` con `fill` non ha bisogno di dimensioni in pixel.

```tsx
import Image from 'next/image'
import type { CardWithFace } from '@/lib/queries/cards'

export default function CardTile({ card }: { card: CardWithFace }) {
  const face = card.faces[0]
  const image = card.images[0]

  return (
    <li className="text-[var(--color-text)]">
      <div className="relative aspect-[63/88] w-full overflow-hidden rounded-lg bg-[var(--color-placeholder)]">
        {image?.localPath ? (
          <Image
            src={image.localPath}
            alt={`${card.cardNo} ${face?.name ?? ''}`}
            fill
            // Deve rispecchiare le colonne reali della griglia: se `sizes` e
            // troppo generoso il browser scarica una variante piu grande del
            // necessario, vanificando il ridimensionamento.
            sizes="(max-width: 640px) 45vw, (max-width: 768px) 30vw, (max-width: 1024px) 22vw, 15vw"
            quality={70}
            className="object-cover"
          />
        ) : null}
      </div>
      <div className="mt-2 text-sm">
        <div className="text-[var(--color-text-muted)]">
          {card.cardNo}
          {card.rarity ? ` · ${card.rarity}` : ''}
        </div>
        <div className="truncate">{face?.name ?? '—'}</div>
      </div>
    </li>
  )
}
```

- [ ] **Step 3: Implementa `src/components/CardGrid.tsx`**

```tsx
import CardTile from '@/components/CardTile'
import type { CardWithFace } from '@/lib/queries/cards'

export default function CardGrid({ cards }: { cards: CardWithFace[] }) {
  if (cards.length === 0) {
    return <p className="mt-10 text-[var(--color-text-muted)]">Nessuna carta in questa espansione.</p>
  }

  return (
    <ul className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {cards.map((card) => (
        <CardTile key={card.cardNo} card={card} />
      ))}
    </ul>
  )
}
```

- [ ] **Step 4: Implementa `src/components/SetSelector.tsx`**

Sostituisce lo stato React con la navigazione: l'espansione selezionata vive nell'URL.

```tsx
'use client'

import { useRouter } from 'next/navigation'

type Option = { code: string; name: string }

export default function SetSelector({ sets, current }: { sets: Option[]; current: string }) {
  const router = useRouter()

  return (
    <div className="text-xl">
      <label htmlFor="espansione">Seleziona Espansione</label>
      <div className="bg-[var(--color-border-strong)] rounded-lg p-4">
        <select
          id="espansione"
          value={current}
          onChange={(e) => router.push(`/espansioni/${e.target.value.toLowerCase()}`)}
        >
          {sets.map((s) => (
            <option key={s.code} value={s.code}>
              {s.code}-{s.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
```

- [ ] **Step 5: Implementa `src/app/espansioni/[code]/page.tsx`**

```tsx
import { notFound } from 'next/navigation'
import CardGrid from '@/components/CardGrid'
import SetSelector from '@/components/SetSelector'
import { getSetWithCards, listSets } from '@/lib/queries/cards'

export default async function EspansionePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const [set, sets] = await Promise.all([getSetWithCards(code), listSets()])

  if (!set) notFound()

  return (
    <div className="w-[90%] m-auto pt-10 pb-20">
      <span className="text-[var(--color-accent)]">CATALOGO CARTE</span>
      <div className="flex justify-between text-[var(--color-text)] mt-5">
        <div>
          <span className="text-3xl">
            {set.code}-{set.name}
          </span>
          <div className="text-[var(--color-text-muted)] mt-1">{set.cards.length} carte</div>
        </div>
        <SetSelector sets={sets} current={set.code} />
      </div>
      <CardGrid cards={set.cards} />
    </div>
  )
}
```

- [ ] **Step 6: Sostituisci `src/app/page.tsx` con un redirect**

```tsx
import { redirect } from 'next/navigation'

export default function Home() {
  redirect('/espansioni/fb01')
}
```

- [ ] **Step 7: Verifica il build**

Run: `npm run build`
Expected: nessun errore di TypeScript.

- [ ] **Step 8: Verifica end-to-end nell'app reale**

Run: `npm run dev`, apri `http://localhost:3000`.

Expected:
- redirect automatico su `/espansioni/fb01`
- titolo «FB01-BOOSTER PACK -AWAKENED PULSE-» con il conteggio carte
- griglia di carte con **immagini visibili**, codice e nome sotto ciascuna
- il menu a tendina elenca tutte le 28 categorie, non più tre
- selezionando FB11 l'URL diventa `/espansioni/fb11` e la griglia cambia
- aprendo direttamente `/espansioni/promo` la pagina si carica con **203 carte**
  (non 731: quello e il numero di VOCI della lista promo, e la regola dei
  conflitti assegna le altre ai booster e agli starter di cui sono alt-art)
- aprendo `/espansioni/event` compare «Nessuna carta in questa espansione», senza errori
- l'estetica scura con l'accento arancione è invariata rispetto al Task 1

- [ ] **Step 9: Misura l'effetto dell'ottimizzazione immagini**

Non basta configurarla: va misurata. Con il server avviato, confronta il peso
di un originale con quello della variante servita in griglia.

```bash
# originale su disco
ls -l public/cards/FB01-003.webp

# variante ottimizzata servita dalla griglia (larghezza 200, qualita 70)
curl -s -H 'Accept: image/avif,image/webp,*/*' \
  -o /tmp/opt.avif -w 'servita: %{size_download} byte, tipo %{content_type}\n' \
  'http://localhost:3000/_next/image?url=%2Fcards%2FFB01-003.webp&w=256&q=70'
```

Expected: la variante servita e nettamente piu piccola dell'originale (attesa
una riduzione dell'ordine dell'80-90% rispetto ai ~90 KB di partenza) e il
`content_type` e `image/avif`. Riporta i due numeri reali nel report: sono la
prova che l'ottimizzazione e attiva, non solo configurata.

- [ ] **Step 10: Esegui l'intera suite di test**

Run: `npm test`
Expected: tutti i test passati.
