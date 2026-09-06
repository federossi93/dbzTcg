# Traduzione italiana dei testi delle carte — piano di implementazione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Portare in italiano tutti i 1.865 testi di abilità distinti del catalogo, con una precisione verificabile a macchina, senza che una parola sbagliata cambi cosa fa una carta.

**Architecture:** Le traduzioni vivono in un archivio JSON indicizzato per **stringa inglese esatta**, non per carta: la ingestion si può rieseguire quante volte si vuole senza invalidarle. La ricerca avviene **lato server** in `getSetWithCards`, così il catalogo completo delle traduzioni (~250 KB) non finisce mai nel bundle del browser: alla pagina arrivano solo le righe del set aperto. Un glossario fissa il termine italiano di ogni parola di gioco, e un validatore automatico lo impone su ogni voce insieme a una serie di invarianti strutturali (numeri, etichette, nomi propri, parentesi). Il lavoro procede a lotti in ordine di frequenza: le righe non ancora tradotte restano in inglese con il marcatore `EN` già presente, quindi l'applicazione è corretta in ogni momento intermedio.

**Tech Stack:** TypeScript, Vitest 4.1.11, tsx 4.23.13, Prisma 7.10.0, Next.js 16.3.4. Nessuna dipendenza nuova.

**Spec:** questo documento. La sezione «Analisi del corpus» è la misura su cui è costruito il piano.

## Global Constraints

- **Il progetto non è un repository git.** Ogni task si chiude con un passo di **verifica eseguita**, non con un commit. Non eseguire `git init` senza chiederlo.
- **Nei test non incollare il testo integrale delle skill delle carte** (materiale protetto di Bandai). I test del traduttore usano stringhe inventate che esercitano le stesse regole. L'archivio `frasi.json` è l'unica eccezione: contenere quel testo è la sua funzione.
- **Non esiste una fonte italiana ufficiale.** `/fw/it/`, `/fw/fr/`, `/fw/de/`, `/fw/es/` rispondono 404; il sito pubblica solo `en` e `ja`. Ogni traduzione è nostra, e va trattata come tale: mai presentata come ufficiale.
- **Nessuna traduzione inventata a metà.** Una riga si traduce per intero o resta in inglese. Il marcatore `EN` accanto alla riga dichiara la lacuna.
- **Il testo memorizzato conserva le etichette in inglese** (`[On Play]`, `[Your Turn]`…). La traduzione delle etichette avviene al render, da `ETICHETTE` in `src/lib/traduzioni.ts`. Cambiare la resa di un'etichetta non deve costringere a riscrivere 1.865 voci.
- **I nomi propri non si traducono mai**: tutto ciò che sta fra `<…>` (nomi di carta) e fra `《…》` (tratti) va copiato carattere per carattere.
- **L'archivio è ordinato per frequenza decrescente**, non alfabeticamente: chi lo apre vede prima ciò che pesa di più, e i lotti si leggono in git diff nell'ordine in cui sono stati fatti.

---

## Analisi del corpus

Misure prese sul database il 2026-09-01, da rileggere se la ingestion viene rieseguita su set nuovi.

| Misura | Valore |
|---|---|
| Righe di abilità totali | 3.244 |
| Righe distinte | 1.865 |
| Distinte dopo aver sostituito i numeri con un segnaposto | 1.798 |
| Distinte dopo aver sostituito anche nomi e tratti | 1.724 |
| Lunghezza media / massima di una riga | 127 / 387 caratteri |
| Coperto oggi dalle 21 regole a riga intera | 1.243 righe = 38% |

**Conseguenza che decide il piano:** la curva di copertura è quasi piatta dopo le prime 25 righe. Le 25 più frequenti valgono il 38%; da lì in poi ogni testo distinto in più vale circa **una** riga in più. Le 100 più frequenti arrivano al 44,8%, le 400 al 54,8%, le 800 al 67,2%. **Non esiste una scorciatoia**: arrivare al 100% significa tradurre praticamente tutte le 1.865 voci. I segnaposto per numeri e nomi risparmiano solo 141 voci su 1.865 e non valgono la complessità di un motore a pattern — che per giunta può sbagliare bersaglio, mentre una corrispondenza per stringa esatta no.

**Decisione che ne segue:** si abbandonano del tutto le espressioni regolari. Ogni riga inglese distinta è una chiave, ogni traduzione un valore. Nessun pattern può scattare dove non deve.

---

## Struttura dei file

| File | Responsabilità |
|---|---|
| `src/lib/traduzioni.ts` | **Modifica.** Resta client-safe: solo `ETICHETTE`, `FAMIGLIE`, `ripulisci`, `traduciEtichetta`, `famigliaEtichetta`. Le 21 regole a riga intera se ne vanno. |
| `src/lib/traduzioni/frasi.json` | **Nuovo.** L'archivio: `{ "<riga inglese esatta>": "<riga italiana>" }`. Solo import server. |
| `src/lib/traduzioni/glossario.ts` | **Nuovo.** Vocabolario controllato: per ogni termine di gioco, come si riconosce in inglese e come deve comparire in italiano. |
| `src/lib/traduzioni/verifica.ts` | **Nuovo.** `verifica(inglese, italiano): Problema[]`. Funzione pura, nessun accesso al filesystem. |
| `src/lib/queries/cards.ts` | **Modifica.** Allega a ogni faccia `skillsIt: (string \| null)[]`, allineato per indice a `skills`. |
| `src/components/CardDialog.tsx` | **Modifica.** Legge `skillsIt` invece di chiamare `traduci()`. Il marcatore `EN` compare dove la voce è `null`. |
| `scripts/traduzioni/mancanti.ts` | **Nuovo.** Stampa la coda di lavoro: righe non tradotte in ordine di frequenza, più la percentuale di copertura. |
| `tests/lib/traduzioni.test.ts` | **Modifica.** Stringhe inventate al posto del testo Bandai. |
| `tests/lib/verifica.test.ts` | **Nuovo.** Ogni regola del validatore, su esempi inventati. |
| `tests/lib/frasi.test.ts` | **Nuovo.** Passa l'intero archivio nel validatore. È il test che tiene onesti i lotti. |

---

## Decisioni prese (2026-09-01)

L'utente ha prima scelto di lasciare in inglese `power`, `combo power` e
`Battle Card`, poi ha cambiato idea: **si traduce tutto**. Vale quest'ultima.

1. **Si traduce tutto.** `power` → `potenza`, `combo power` → `potenza combo`,
   `Battle Card` → `Carta Battaglia`, e con loro i nomi di zona e di modalità:
   `Battle Area` → `Area di Battaglia`, `Rest Mode` → `Modalità Riposo`, e così
   via. L'etichetta della scheda resta `Potenza` / `Potenza combo`.
2. **Le etichette si traducono in italiano.** `[On Play]` si mostra
   `[Quando Entra]`. L'inglese resta raggiungibile dal commutatore EN.
3. **Restano invariati solo i termini senza corrispondente italiano:** `Ki`,
   `combo`, `Leader`, `Extra`, più tutto ciò che sta fra `<…>` (nomi di carta)
   e `《…》` (tratti), che sono nomi propri.

Nessuna decisione resta aperta: i lotti possono partire.

## Glossario proposto

Ricavato dai bigrammi e trigrammi più frequenti del corpus, non dalla memoria. Le colonne `Riconosco` e `Richiedo` sono i pattern che il validatore applica.

| Inglese | Italiano | Nota |
|---|---|---|
| Battle Card / Battle Cards | Carta Battaglia / Carte Battaglia | |
| combo | combo | invariato |
| Battle Area | Area di Battaglia | |
| Energy Area | Area Energia | |
| Energy Marker | Segnalino Energia | |
| Rest Mode | Modalità Riposo | |
| Active Mode | Modalità Attiva | |
| Drop | Scarto | la zona, sempre maiuscola |
| deck | mazzo | |
| hand | mano | |
| life | vita | |
| Leader | Leader | invariato, è il tipo di carta |
| Extra | Extra | invariato, è il tipo di carta |
| Ki | Ki | invariato |
| power | potenza | |
| combo power | potenza combo | |
| cost | costo | |
| special traits | tratti speciali | |
| KO / KO'd | KO / messo KO | |
| draw | pescare (imperativo: «Pesca») | |
| discard | scartare | |
| play (a card) | giocare | |
| switch to | portare in | |
| attack / attacking | attacco / attaccare | |
| block / blocking | bloccare | |
| combo | combo | invariato |
| turn | turno | |
| opponent / opponent's | avversario / del tuo avversario | |
| up to | fino a | |
| or less | o meno | |
| top of your deck | cima del tuo mazzo | |
| in play | in gioco | |

**Registro:** seconda persona singolare, imperativo dove l'inglese è imperativo («Draw 1 card.» → «Pesca 1 carta.»). Numeri in cifre. Nessun «tu» esplicito quando l'italiano non lo richiede.

---

## ~~Task 1: Spostare la traduzione sul server e introdurre l'archivio~~ — FATTO (2026-09-01)

Eseguito. L'archivio è stato **seminato** dalle 21 regole invece che lasciato
vuoto: uno script usa e getta le ha espanse nelle 32 righe inglesi distinte
che coprivano, poi è stato cancellato insieme all'array `RIGHE`. La copertura
non è mai scesa sotto il 38%.

Verifiche eseguite: `tsc` pulito, 79 test verdi, pagina `200`, `Pesca 1 carta`
presente nell'HTML servito, e `grep` sui chunk client **senza risultati** —
l'archivio non attraversa il confine col browser.

<details><summary>Passi originali</summary>

### Task 1 (originale)

Nessuna traduzione nuova in questo task: solo il posto dove vivranno. Alla fine il comportamento visibile è identico a oggi.

**Files:**
- Create: `src/lib/traduzioni/frasi.json`
- Modify: `src/lib/traduzioni.ts` (rimuove `RIGHE` e `traduci`)
- Modify: `src/lib/queries/cards.ts:52-80` (la `.map` che costruisce `printings`)
- Modify: `src/components/CardDialog.tsx` (la `.map` su `faccia.skills`)
- Test: `tests/lib/traduzioni.test.ts`

**Interfaces:**
- Produce: `traduciRiga(inglese: string): string | null` in `src/lib/traduzioni/frasi.ts` — `null` quando l'archivio non ha la chiave.
- Produce: ogni `CardFace` in `Printing` guadagna `skillsIt: (string | null)[]`, stesso indice di `skills`.
- Consuma: `ripulisci` e `traduciEtichetta`, già in `src/lib/traduzioni.ts`.

- [ ] **Step 1: Creare l'archivio vuoto**

```bash
echo '{}' > src/lib/traduzioni/frasi.json
```

- [ ] **Step 2: Scrivere il test che fallisce**

In `tests/lib/traduzioni.test.ts`, sostituire i test che chiamano `traduci` con:

```ts
import { traduciRiga } from '@/lib/traduzioni/frasi'

test('una riga assente dall archivio non viene inventata', () => {
  expect(traduciRiga('[Permanent] Nothing like this is printed on any card.')).toBeNull()
})
```

- [ ] **Step 3: Verificare che fallisca**

Run: `npx vitest run tests/lib/traduzioni.test.ts`
Atteso: FAIL, `Cannot find module '@/lib/traduzioni/frasi'`.

- [ ] **Step 4: Scrivere il lettore dell'archivio**

`src/lib/traduzioni/frasi.ts`:

```ts
import { ripulisci } from '@/lib/traduzioni'
import archivio from './frasi.json'

/**
 * Indicizzato per stringa inglese esatta, non per carta: rieseguire la
 * ingestion non invalida nulla. `null` quando la riga non è ancora tradotta —
 * chi la mostra deve dichiararlo, non arrangiarsi.
 */
export function traduciRiga(inglese: string): string | null {
  return (archivio as Record<string, string>)[ripulisci(inglese)] ?? null
}
```

- [ ] **Step 5: Verificare che passi**

Run: `npx vitest run tests/lib/traduzioni.test.ts`
Atteso: PASS.

- [ ] **Step 6: Rimuovere `RIGHE` e `traduci` da `src/lib/traduzioni.ts`**

Cancellare l'array `RIGHE` e la funzione `traduci`. Restano `ETICHETTE`, `FAMIGLIE`, `FAMIGLIA_PER_ETICHETTA`, `famigliaEtichetta`, `traduciEtichetta`, `ripulisci`, `originale`. Esportare `ripulisci` (oggi è privata).

- [ ] **Step 7: Allegare `skillsIt` nel query layer**

In `src/lib/queries/cards.ts`, dentro la `.map` che costruisce `printings`, sostituire `front` e `back` con versioni arricchite:

```ts
const conTraduzioni = (faccia: (typeof image.card.faces)[number] | undefined) =>
  faccia ? { ...faccia, skillsIt: faccia.skills.map(traduciRiga) } : null
```

e usarla per `front` e `back`. Aggiungere l'import di `traduciRiga`.

- [ ] **Step 8: Leggere `skillsIt` nella scheda**

In `src/components/CardDialog.tsx`, sostituire il blocco che chiama `traduci` con:

```tsx
{faccia.skills.map((skill, i) => {
  const italiano_ = italiano ? faccia.skillsIt[i] : null
  return (
    <Abilita
      key={skill}
      testo={traduciEtichetta_riga(italiano_ ?? originale(skill))}
      originale={italiano && !italiano_}
    />
  )
})}
```

dove `traduciEtichetta_riga` è la sostituzione delle etichette già presente oggi dentro `traduci`, estratta in `src/lib/traduzioni.ts` come:

```ts
export const traduciEtichetteRiga = (testo: string) =>
  testo.replace(/\[([^\]]+)\]/g, (_, contenuto: string) => `[${traduciEtichetta(contenuto)}]`)
```

Rinominare la chiamata di conseguenza. Rimuovere l'import di `traduci`.

- [ ] **Step 9: Verifica eseguita**

```bash
npx tsc --noEmit && npm run lint && npm test
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/espansioni/fb01
```

Atteso: nessun errore di tipo, test verdi, `200`. Aprire una carta: tutte le righe mostrano il marcatore `EN` (l'archivio è vuoto), il commutatore EN funziona.

- [ ] **Step 10: Controllare che l'archivio non sia nel bundle client**

```bash
grep -rl "An energy marker placed under a card" .next/static/chunks/ | head
```

Atteso: **nessun risultato**. Se ne compare uno, `frasi.json` è finito nel browser: significa che un modulo client importa `frasi.ts`, e va spezzata quella catena di import.

</details>

---

## ~~Task 2: Glossario e validatore~~ — FATTO (2026-09-01)

Eseguito. `src/lib/traduzioni/glossario.ts` e `src/lib/traduzioni/verifica.ts`
esistono, con `tests/lib/verifica.test.ts` a coprire ogni regola.

Il validatore ha già fatto il suo mestiere in fase di collaudo: passato sulle
32 voci seminate ha segnalato `per` come residuo inglese dentro «una volta per
turno», che è italiano corretto. `per` è uscito dalla lista, insieme a `in`,
`a`, `e` e `all` — un falso allarme ripetuto insegna a ignorare il validatore,
ed è peggio di un controllo mancante. C'è un test che presidia quei tre casi.

<details><summary>Passi originali</summary>

### Task 2 (originale)

**Files:**
- Create: `src/lib/traduzioni/glossario.ts`
- Create: `src/lib/traduzioni/verifica.ts`
- Test: `tests/lib/verifica.test.ts`

**Interfaces:**
- Produce: `verifica(inglese: string, italiano: string): string[]` — elenco di problemi in italiano, vuoto se la voce è a posto.
- Produce: `GLOSSARIO: { en: RegExp; it: RegExp; nome: string }[]`.

- [ ] **Step 1: Scrivere i test che falliscono**

`tests/lib/verifica.test.ts`, con stringhe inventate (mai testo Bandai):

```ts
import { expect, test } from 'vitest'
import { verifica } from '@/lib/traduzioni/verifica'

test('una voce corretta non produce problemi', () => {
  expect(verifica('[On Play] Draw 2 cards.', '[On Play] Pesca 2 carte.')).toEqual([])
})

test('un numero perso è un problema', () => {
  expect(verifica('Draw 2 cards.', 'Pesca carte.')).toContain('numeri diversi: 2 → nessuno')
})

test('un numero cambiato è un problema', () => {
  expect(verifica('Draw 2 cards.', 'Pesca 3 carte.')).toContain('numeri diversi: 2 → 3')
})

test('le etichette devono restare in inglese e nello stesso ordine', () => {
  expect(verifica('[On Play][Your Turn] Do it.', '[On Play] Fallo.')).toContain(
    'etichette diverse: [On Play][Your Turn] → [On Play]',
  )
  expect(verifica('[On Play] Do it.', '[Quando Entra] Fallo.')).toContain(
    'etichette diverse: [On Play] → [Quando Entra]',
  )
})

test('i nomi propri si copiano, non si traducono', () => {
  expect(verifica('Play <Son Goku>.', 'Gioca <Figlio Goku>.')).toContain(
    'nomi propri diversi: <Son Goku> → <Figlio Goku>',
  )
  expect(verifica('Cards with 《Saiyan》.', 'Carte con 《Saiyano》.')).toContain(
    'nomi propri diversi: 《Saiyan》 → 《Saiyano》',
  )
})

test('le parentesi del promemoria devono restare bilanciate e nello stesso numero', () => {
  expect(verifica('[Blocker] (A note.)', '[Blocker] Una nota.')).toContain('parentesi diverse: 1 → 0')
})

test('un termine di glossario va reso con il termine deciso', () => {
  expect(verifica('Switch to Rest Mode.', 'Portalo in Modalità Riposante.')).toContain(
    'glossario: "Rest Mode" richiede "Modalità Riposo"',
  )
})

test('un residuo inglese segnala una traduzione lasciata a metà', () => {
  expect(verifica('Draw 2 cards from your deck.', 'Pesca 2 cards dal tuo mazzo.')).toContain(
    'residuo inglese: cards',
  )
})

test('un residuo dentro un nome proprio non è un residuo', () => {
  // <Card Name> resta in inglese per definizione: non va segnalato.
  expect(verifica('Play <Master Roshi>.', 'Gioca <Master Roshi>.')).toEqual([])
})
```

- [ ] **Step 2: Verificare che falliscano**

Run: `npx vitest run tests/lib/verifica.test.ts`
Atteso: FAIL, modulo inesistente.

- [ ] **Step 3: Scrivere il glossario**

`src/lib/traduzioni/glossario.ts` — una voce per riga della tabella «Glossario proposto», nella forma:

```ts
/**
 * Vocabolario controllato. `en` riconosce il termine nella riga inglese, `it`
 * è ciò che la traduzione DEVE contenere quando `en` ha trovato qualcosa.
 * Serve a una cosa sola: che lo stesso termine di gioco non venga reso in due
 * modi diversi su due carte diverse, che è l'errore che rende un catalogo
 * inaffidabile senza che nessuna singola voce sembri sbagliata.
 */
export const GLOSSARIO = [
  { nome: 'Rest Mode', en: /\bRest Mode\b/, it: /\bModalità Riposo\b/ },
  { nome: 'Active Mode', en: /\bActive Mode\b/, it: /\bModalità Attiva\b/ },
  { nome: 'Battle Area', en: /\bBattle Area\b/, it: /\bArea di Battaglia\b/ },
  { nome: 'Energy Area', en: /\bEnergy Area\b/, it: /\bArea Energia\b/ },
  { nome: 'Energy Marker', en: /\bEnergy Marker\b/, it: /\bSegnalino Energia\b/ },
  { nome: 'Battle Card', en: /\bBattle Cards?\b/, it: /\bCart[ae] Battaglia\b/ },
  { nome: 'special traits', en: /\bspecial traits\b/, it: /\btratti speciali\b/ },
  { nome: 'Drop', en: /\bthe Drop\b/, it: /\blo Scarto\b/ },
  { nome: 'deck', en: /\bdeck\b/, it: /\bmazzo\b/ },
  { nome: 'hand', en: /\byour hand\b/, it: /\btua mano\b/ },
  { nome: 'life', en: /\byour life\b/, it: /\btua vita\b/ },
  { nome: 'cost', en: /\ba cost of\b/, it: /\bcosto\b/ },
  { nome: 'up to', en: /\bup to\b/, it: /\bfino a\b/ },
  { nome: 'or less', en: /\bor less\b/, it: /\bo meno\b/ },
]

/**
 * Parole che in una riga tradotta non hanno più ragione di esserci. Non
 * comprende i termini che il glossario lascia invariati (Ki, combo, power,
 * Leader, Extra), né ciò che sta dentro <…> e 《…》, che il validatore
 * rimuove prima di cercarle.
 */
export const RESIDUI_INGLESI =
  /\b(the|your|this|that|these|those|from|with|when|whenever|card|cards|and|you|opponent|opponents|turn|play|played|life|hand|deck|draw|discard|choose|place|placed|switch|attack|attacking|block|blocking|cost|less|more|instead|until|during|each|all|any|other|another|may|can|cannot|gets|get|is|are|was|be)\b/i
```

- [ ] **Step 4: Scrivere il validatore**

`src/lib/traduzioni/verifica.ts`:

```ts
import { GLOSSARIO, RESIDUI_INGLESI } from './glossario'

const numeri = (t: string) => t.match(/\d[\d,]*/g) ?? []
const etichette = (t: string) => t.match(/\[[^\]]+\]/g) ?? []
const nomiPropri = (t: string) => t.match(/<[^>]*>|《[^》]*》/g) ?? []
const parentesi = (t: string) => (t.match(/\(/g) ?? []).length

/**
 * Nessuno di questi controlli sa se la traduzione è *giusta*: sanno dire se è
 * strutturalmente incompatibile con l'originale, che è dove finiscono quasi
 * tutti gli errori veri — una clausola saltata, un numero copiato male, un
 * termine reso in due modi. Il resto lo deve leggere una persona.
 */
export function verifica(inglese: string, italiano: string): string[] {
  const problemi: string[] = []
  const mostra = (v: string[]) => (v.length ? v.join('') : 'nessuno')

  if (numeri(inglese).join(',') !== numeri(italiano).join(','))
    problemi.push(`numeri diversi: ${mostra(numeri(inglese))} → ${mostra(numeri(italiano))}`)

  if (etichette(inglese).join('') !== etichette(italiano).join(''))
    problemi.push(`etichette diverse: ${mostra(etichette(inglese))} → ${mostra(etichette(italiano))}`)

  if (nomiPropri(inglese).join('') !== nomiPropri(italiano).join(''))
    problemi.push(`nomi propri diversi: ${mostra(nomiPropri(inglese))} → ${mostra(nomiPropri(italiano))}`)

  if (parentesi(inglese) !== parentesi(italiano))
    problemi.push(`parentesi diverse: ${parentesi(inglese)} → ${parentesi(italiano)}`)

  for (const voce of GLOSSARIO)
    if (voce.en.test(inglese) && !voce.it.test(italiano))
      problemi.push(`glossario: "${voce.nome}" richiede "${voce.it.source.replace(/\\b/g, '')}"`)

  // I nomi propri restano in inglese per definizione: vanno tolti prima di
  // cercare residui, o ogni <Master Roshi> sembrerebbe una svista.
  const residuo = italiano.replace(/<[^>]*>|《[^》]*》|\[[^\]]+\]/g, ' ').match(RESIDUI_INGLESI)
  if (residuo) problemi.push(`residuo inglese: ${residuo[0]}`)

  return problemi
}
```

- [ ] **Step 5: Verificare che i test passino**

Run: `npx vitest run tests/lib/verifica.test.ts`
Atteso: PASS, tutti.

Se un messaggio non combacia alla lettera con quello atteso dal test, **correggere il validatore, non il test**: i messaggi sono ciò che leggerà chi traduce, e devono dire cosa fare.

- [ ] **Step 6: Verifica eseguita**

```bash
npx tsc --noEmit && npm run lint && npm test
```

</details>

---

## ~~Task 3: Coda di lavoro e rete di sicurezza sull'archivio~~ — FATTO (2026-09-01)

Eseguito: `scripts/traduzioni/mancanti.ts`, la voce `traduzioni:mancanti` in
`package.json` e `tests/lib/frasi.test.ts`, che passa l'intero archivio nel
validatore a ogni `npm test`.

<details><summary>Passi originali</summary>

### Task 3 (originale)

**Files:**
- Create: `scripts/traduzioni/mancanti.ts`
- Create: `tests/lib/frasi.test.ts`
- Modify: `package.json` (script `traduzioni:mancanti`)

**Interfaces:**
- Consuma: `verifica` dal Task 2, `traduciRiga` dal Task 1.

- [ ] **Step 1: Scrivere il test che passa l'archivio nel validatore**

`tests/lib/frasi.test.ts`:

```ts
import { expect, test } from 'vitest'
import archivio from '@/lib/traduzioni/frasi.json'
import { verifica } from '@/lib/traduzioni/verifica'

/**
 * È il test che tiene onesti i lotti: ogni voce aggiunta passa dal validatore
 * appena qualcuno lancia `npm test`, non quando qualcuno si ricorda di
 * controllare. Un archivio vuoto lo supera — è il punto di partenza, non un
 * fallimento.
 */
test('ogni voce dell archivio è strutturalmente compatibile con l originale', () => {
  const guasti = Object.entries(archivio as Record<string, string>)
    .map(([en, it]) => ({ en, problemi: verifica(en, it) }))
    .filter((v) => v.problemi.length > 0)

  // Il messaggio deve elencare cosa correggere, non solo che qualcosa non va.
  expect(guasti.map((g) => `${g.en.slice(0, 60)}… → ${g.problemi.join('; ')}`)).toEqual([])
})
```

- [ ] **Step 2: Verificare che passi su archivio vuoto**

Run: `npx vitest run tests/lib/frasi.test.ts`
Atteso: PASS.

- [ ] **Step 3: Scrivere lo script della coda**

`scripts/traduzioni/mancanti.ts`:

```ts
import { prisma } from '@/lib/prisma'
import { traduciRiga } from '@/lib/traduzioni/frasi'

/**
 * La coda di lavoro, in ordine di frequenza: tradurre dall'alto significa che
 * ogni lotto vale il massimo di righe visibili possibile. Stampa anche la
 * copertura, che è l'unica misura di avanzamento che conti.
 */
const quante = Number(process.argv[2] ?? 40)

const facce = await prisma.cardFace.findMany({ select: { skills: true } })
const frequenza = new Map<string, number>()
for (const f of facce) for (const s of f.skills) frequenza.set(s, (frequenza.get(s) ?? 0) + 1)

const totale = [...frequenza.values()].reduce((a, b) => a + b, 0)
const coperte = [...frequenza].filter(([s]) => traduciRiga(s)).reduce((a, [, c]) => a + c, 0)

const mancanti = [...frequenza].filter(([s]) => !traduciRiga(s)).sort((a, b) => b[1] - a[1])

console.log(`copertura: ${coperte}/${totale} righe = ${Math.round((coperte / totale) * 100)}%`)
console.log(`testi distinti da tradurre: ${mancanti.length}\n`)
for (const [testo, conteggio] of mancanti.slice(0, quante)) {
  console.log(JSON.stringify(testo), `— ${conteggio} carte`)
}

await prisma.$disconnect()
```

- [ ] **Step 4: Aggiungere lo script a package.json**

```json
"traduzioni:mancanti": "tsx scripts/traduzioni/mancanti.ts"
```

- [ ] **Step 5: Verifica eseguita**

```bash
npm run traduzioni:mancanti 5
```

Atteso: `copertura: 0/3244 righe = 0%`, `testi distinti da tradurre: 1865`, e cinque righe in ordine di frequenza decrescente, la prima da 180 carte.

</details>

---

## ~~Task 4: Recepire la regola derivata~~ — NON SERVE PIÙ

La decisione «si traduce tutto» la assorbe: non c'è più una regola derivata da
confermare. Le tre voci seminate che dicevano `power` e `combo power` sono
state corrette in `potenza` e `potenza combo`, e l'etichetta della scheda è
tornata `Potenza`.

<details><summary>Passi originali</summary>

### Task 4 (originale)

- [ ] **Step 1: Ottenere la risposta sulla regola derivata**

Vedi «Regola derivata» sopra. È l'ultima scelta che si propaga su tutto.

- [ ] **Step 2: Allineare glossario, archivio e tabella**

Modificare `src/lib/traduzioni/glossario.ts` e la tabella «Glossario proposto» di questo documento perché combacino con la risposta. Se i nomi di zona restano in inglese, correggere le sette voci già seminate che li traducono e toglierli da `RESIDUI_INGLESI`.

- [ ] **Step 3: Verifica eseguita**

```bash
npm test
```

</details>

---

## ~~Task 5..N: I lotti di traduzione~~ — FATTO (2026-09-01)

Eseguito in 23 lotti. **Copertura 3.244/3.244 righe = 100%**, 1.861 voci in
archivio, zero testi rimasti.

Lo strumento che ha retto il lavoro è `scripts/traduzioni/applica.ts`: chi
traduce fornisce solo le stringhe italiane in ordine di coda, la chiave inglese
non si ricopia e quindi non si può ricopiare male. Un disallineamento farebbe
saltare numeri e nomi propri, e il validatore bloccherebbe l'intero lotto.

**Il validatore ha respinto quattro lotti**, in tutti e quattro i casi con
ragione:

- due errori veri di traduzione: `up to 1 **each** of A and B` reso con due
  «1» invece di uno («1 ciascuno fra A e B»), e due frasi in cui l'ordine dei
  numeri italiano non seguiva l'originale (`… di 6 … di (2)` invertiti).
- due regole troppo strette, corrette nella regola e non nella traduzione:
  `up to` scattava anche su «add **up to** a total power of» (che significa
  «sommare a», non «fino a»), e il confronto dei nomi propri era per sequenza
  invece che per insieme, mentre l'italiano riordina legittimamente
  («《Saiyan》-only <Son Goku>» → «un <Son Goku> solo-《Saiyan》»).

**Difetti della fonte incontrati e gestiti** (tutti da segnalare allo scraper):

- entità HTML non decodificate: `＆#039;` per l'apostrofo, `＆lt;DA＆gt;` per
  `<DA>`. `ripulisci` ora le decodifica, e `applica.ts` normalizza la chiave
  come la normalizza la lettura — altrimenti quelle voci sarebbero rimaste
  irraggiungibili per sempre.
- un frammento di markup dentro un nome di carta: `<Go</span>tenks>`.
- un nome troncato: `play up to 1 <Krillin> or : Childhood>`.
- una riga di abilità spezzata in due voci da un a capo (`…you don't have to
  pay the` + `cost.`).
- la stessa frase stampata in due modi (spazio prima dei due punti, apostrofo
  dritto o ricciolo, `[Blocker]` con parentesi quadre o tonde).

Copiati verbatim: a corrispondenza per stringa esatta si pagano in voci
doppie, non in rischio.

<details><summary>Passi originali</summary>

Un lotto = 40 testi distinti. Ogni lotto è un task a sé: si apre, si chiude e si verifica da solo, e interrompere il lavoro dopo un lotto qualsiasi lascia l'applicazione in uno stato corretto.

**Files (identici a ogni lotto):**
- Modify: `src/lib/traduzioni/frasi.json`

- [ ] **Step 1: Prendere il lotto dalla coda**

```bash
npm run traduzioni:mancanti 40
```

- [ ] **Step 2: Tradurre le 40 righe**

Regole, in ordine di precedenza:
1. **Glossario** — ogni termine della tabella si rende sempre allo stesso modo.
2. **Etichette in inglese** — `[On Play]` resta `[On Play]` dentro il valore memorizzato.
3. **Nomi propri copiati** — `<…>` e `《…》` carattere per carattere, inclusi gli spazi.
4. **Numeri identici** — stessa cifra, stesso posto, virgole comprese.
5. **Struttura identica** — se l'inglese ha due frasi, l'italiano ha due frasi; se ha una parentesi di promemoria, l'italiano ce l'ha.
6. **Nel dubbio, non tradurre.** Una riga lasciata fuori dall'archivio mostra il marcatore `EN` ed è onesta. Una riga tradotta a intuito è un errore che nessuno noterà finché non fa perdere una partita.

Aggiungere le voci in coda a `frasi.json`, in ordine di frequenza decrescente.

- [ ] **Step 3: Far girare il validatore su tutto l'archivio**

Run: `npx vitest run tests/lib/frasi.test.ts`
Atteso: PASS. Se fallisce, il messaggio elenca le voci e il problema di ciascuna: **correggere la traduzione**, mai allentare il validatore per farlo tacere.

- [ ] **Step 4: Misurare l'avanzamento**

```bash
npm run traduzioni:mancanti 0
```

Atteso: la copertura è salita. Annotare la percentuale nel messaggio di chiusura del lotto.

- [ ] **Step 5: Rilettura a campione**

Aprire la pagina, aprire tre carte fra quelle appena tradotte, leggere le righe in italiano e confrontarle con il commutatore `EN`. Il validatore non sa se la traduzione è *giusta*: questo passo sì.

- [ ] **Step 6: Verifica eseguita**

```bash
npm test && npx tsc --noEmit
```

</details>

---

## Task finale: Chiusura — FATTO (2026-09-01)

`copertura: 3244/3244 righe = 100%`. 88 test verdi, `tsc` pulito, lint pulito,
pagina `200`, e il `grep` sui chunk client senza risultati: l'archivio non
attraversa il confine col browser.

Il marcatore `EN` resta a presidio: il prossimo set che la ingestion porterà in
casa avrà righe nuove e non tradotte, e devono dichiararsi tali invece di
sparire.

<details><summary>Passi originali</summary>

### Task finale (originale)

- [ ] **Step 1: Verificare la copertura totale**

```bash
npm run traduzioni:mancanti 0
```

Atteso: `copertura: 3244/3244 righe = 100%`.

- [ ] **Step 2: Non rimuovere il marcatore `EN`**

Resta a presidio: il prossimo set che la ingestion porterà in casa avrà righe nuove e non tradotte, e devono dichiararsi tali invece di sparire.

- [ ] **Step 3: Aggiornare il conteggio in questo documento**

La tabella «Analisi del corpus» va rimisurata: i numeri lì scritti valgono per il catalogo del 2026-09-01.

- [ ] **Step 4: Verifica eseguita**

```bash
npm test && npm run lint && npx tsc --noEmit
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/espansioni/fb01
grep -rl "An energy marker placed under a card" .next/static/chunks/ | head
```

Atteso: test verdi, `200`, e **nessun risultato** dal grep — l'archivio non deve mai finire nel bundle del browser.

</details>
