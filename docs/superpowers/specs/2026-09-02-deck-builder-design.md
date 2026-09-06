# Costruttore di mazzi — progetto

**Data:** 2026-09-02
**Stato:** approvato in chat, da tradurre in piano di implementazione.

## Obiettivo

Permettere di costruire un mazzo legale di Fusion World: si sceglie un Leader,
e da quel momento si vedono solo le carte che quel Leader consente. Il
costruttore impedisce le mosse illegali invece di segnalarle dopo — stile
Hearthstone, come richiesto.

---

## Le regole, dalla fonte ufficiale

Citate dal *Comprehensive Rules* ufficiale, §6-1 «Leader Cards and Decks». Non
da riassunti di terzi: quelli in circolazione omettono che il Leader sta fuori
dal conteggio.

| # | Regola |
|---|---|
| 6-1-2 | «Each player needs exactly **1 Leader Card** to play.» |
| 6-1-3 | «A player needs a deck with **50 to 60 cards** constructed out of **Battle Cards and Extra Cards**.» |
| 6-1-4-1 | «If your Leader doesn't have a certain color, you **can't include a card with that color** in your deck.» |
| 6-1-4-2 | «A deck can only include up to **4 copies** of a card with the same **card number**.» |
| 6-1-4-3 | Le abilità `[Permanent]` che modificano le regole di costruzione **sostituiscono** quelle sopra. |

Conseguenze che il codice deve rispettare:

- **Il Leader non conta** nelle 50-60. Il mazzo è Battle + Extra.
- **I Segnalini Energia non stanno nel mazzo** (regola 6-2-1-10: sono una
  componente a parte).
- Il limite di 4 è **per numero di carta**, non per stampa.

## Cosa dice il nostro pool

Misure sul database del 2026-09-02.

| | |
|---|---|
| Leader | 79 — Giallo 16, Rosso 17, Verde 16, Blu 15, Nero 14, **`ALL` 1** (FP-030) |
| Battle + Extra | 1.795 carte |
| Per colore | Giallo 375, Rosso 370, Verde 365, Blu 351, Nero 325 |
| Senza colore in database | **7** (vedi sotto), più 2 senza scheda |
| Carte che alterano le regole di costruzione | **2** |

### Le due eccezioni al limite di 4

Sono `[Permanent]` che ricadono sotto 6-1-4-3, e vanno gestite o il blocco
sarebbe **sbagliato proprio su di esse**:

1. `[Permanent] You can include as many copies of this card in your deck as you like.` — nessun limite.
2. `[Dragon Ball] (You can include as many copies of cards with [Dragon Ball] in your deck as you like, including cards with the same number, as long as the total number doesn't exceed 7.)` — copie illimitate per numero, ma **massimo 7 carte `[Dragon Ball]` in totale**.

### Le 7 carte senza colore — difetto della fonte, con soluzione

FP-009, FP-010, FP-011, FP-013, FP-014, FP-015, FP-026 hanno `color = null`
perché **il sito le pubblica così**: la cella Color contiene
`<div class="colValue" data-color="no-color">-</div>`. Il parser è fedele, la
lacuna è a monte.

Ma il colore è ricavabile dal **costo specificato**, e la corrispondenza è
univoca — verificata su 2.131 osservazioni, nessun simbolo mappa su due colori:

| Simbolo | Colore | Occorrenze |
|---|---|---|
| `B` | Black | 390 |
| `G` | Green | 518 |
| `R` | Red | 412 |
| `U` | Blue | 392 |
| `Y` | Yellow | 419 |

**Questo non è un problema del solo costruttore.** Oggi il filtro colore della
pagina espansioni salta quelle 7 carte in silenzio: sono un difetto già
presente, che il deck builder rende soltanto visibile. La correzione va quindi
in un punto condiviso, non dentro il costruttore.

### Le 2 carte senza scheda

FP-022 e FP-023 non hanno faccia (il sito serve una pagina di dettaglio vuota),
quindi non hanno colore né costo specificato: **non sono ricavabili**. Nessun
Leader può includerle legalmente, quindi restano fuori da ogni pool. È corretto
così, ma va scritto: non devono comparire e poi essere rifiutate.

---

## Decisioni di progetto

### 1. Il costruttore lavora su carte, non su stampe

Il limite di 4 è per numero di carta, e le art alternative non cambiano nulla
nel mazzo. Il pool sono quindi **1.795 carte** Battle+Extra, non le loro
stampe: una immagine per numero, scegliendo la stampa base (`variant = ''`).

Le uniche due carte prive di stampa base sono FP-022 e FP-023, che sono già
fuori dal pool perché senza colore: nessun altro caso, quindi la scelta della
stampa base non ha bisogno di un ripiego.

Le alt-art restano una scelta estetica del catalogo, non del deck building.
Contare le stampe produrrebbe mazzi illegali.

### 2. Il pool si carica per colore

Caricare l'intero catalogo peserebbe oltre 2 MB di dati serializzati. Non
serve, e sono **le regole stesse** a dirlo: scelto il Leader, le carte di altri
colori sono illegali.

- La schermata iniziale carica **solo i 79 Leader**.
- Scelto il Leader, si carica il pool del **suo colore**: ~360 carte.
- Il solo Leader `ALL` (FP-030) carica tutto. È l'unico caso pesante, ed è uno.

Ricerca e filtri restano lato client sul pool caricato, come già nel catalogo:
nessun viaggio al server mentre si costruisce.

### 3. Le regole in un modulo puro

`src/lib/mazzo.ts`, sulla falsariga di `search.ts` e `verifica.ts`: funzioni
pure, testabili senza React né database.

```ts
coloriAmmessi(leader): Colore[]           // il colore del Leader, o tutti se ALL
puoAggiungere(mazzo, carta): true | string // true, oppure il motivo del rifiuto
problemi(mazzo): string[]                  // cosa manca perché sia legale
```

`puoAggiungere` restituisce il **motivo** e non un booleano: la stessa funzione
serve a spegnere il pulsante e a spiegare perché, e due funzioni separate
finirebbero per divergere.

### 4. Forma dei dati, pensata per migrare

```ts
type Mazzo = {
  id: string                      // diventerà la chiave primaria
  nome: string
  leader: string                  // cardNo
  carte: Record<string, number>   // cardNo → copie
  creato: string                  // ISO
  aggiornato: string
}
```

Piatta, senza riferimenti agli oggetti carta: passare a due tabelle
`Deck` / `DeckCard` è una trasposizione, non una riscrittura del costruttore.
Il negozio è lo stesso schema di `collezione.ts` e `lingua.ts`
(`useSyncExternalStore` più `localStorage`), quindi non introduce un
meccanismo nuovo.

**ponytail:** niente sincronizzazione fra dispositivi né condivisione finché
non ci sono account e tabelle. La forma dei dati è già pronta, il resto no.

### 5. Comportamento della validazione

Blocca ciò che è sempre illegale, mostra ciò che dipende dall'essere finito:

| Situazione | Comportamento |
|---|---|
| 5ª copia della stessa carta | **Bloccata** (salvo le due eccezioni) |
| Carta di colore fuori dal Leader | **Non compare nel pool** |
| 61ª carta | **Bloccata** |
| 8ª carta `[Dragon Ball]` | **Bloccata** |
| Meno di 50 carte | **Indicatore**, non errore: si parte da zero |

### 6. Rotte

- `/decks` — i mazzi salvati, con «Nuovo mazzo».
- `/decks/[id]` — il costruttore.
- La voce **Decks** in navbar si accende (oggi è dichiarata spenta).

### 7. Layout

La colonna destra è sempre «il contesto» e cambia ruolo, senza salti di
impaginazione fra i due momenti:

```
PASSO 1 — scelta del Leader        PASSO 2 — la colonna diventa il mazzo
┌──────────────┬────────────┐      ┌──────────────┬────────────┐
│              │ LEADER     │      │ filtri  cerca│ [Leader]   │
│  Scegli un   │ □ □ □ □    │      │ ──────────── │ Son Goku   │
│  Leader per  │ □ □ □ □    │  →   │ □ □ □ □ □ □  │ ────────── │
│  cominciare. │ □ □ □ □    │      │ □ □ □ □ □ □  │ 2× Vegeta  │
│ (pool spento)│  79 Leader │      │ □ □ □ □ □ □  │ 4× Krillin │
└──────────────┴────────────┘      │              │  37 / 50   │
                                   └──────────────┴────────────┘
```

---

## Verifica

Le regole sono funzioni pure: si testano direttamente, senza montare React.

- `coloriAmmessi` su un Leader normale e sul Leader `ALL`.
- `puoAggiungere`: 5ª copia bloccata; 5ª copia **ammessa** sulla carta a copie
  illimitate; 8ª `[Dragon Ball]` bloccata mentre la 7ª passa; colore fuori dal
  Leader rifiutato; 61ª carta bloccata.
- `problemi`: mazzo a 49 carte, mazzo a 50, mazzo senza Leader.
- Il negozio: un mazzo salvato sopravvive al ricaricamento (stessa prova di
  `collezione.test.ts`, con `localStorage` finto).
- Query: il pool di un colore non contiene carte di altri colori, contiene le
  carte con colore ricavato dal costo specificato, e non contiene FP-022/023.

**Vincolo di progetto** (`AGENTS.md`): nei test non si incolla il testo
integrale delle skill.

---

## Fuori perimetro

Niente import/export in formato testo, niente curva dei costi o statistiche,
niente condivisione con link, niente simulazione di pescata, niente conteggio
di quante copie possiedi davvero. Si aggiungono dopo, se servono.

## Rischi noti

1. **Il Leader `ALL`** è l'unico caso che carica l'intero pool. Se diventassero
   molti, la scelta «pool per colore» va ripensata.
2. **Leader a più colori** non esistono oggi: il campo `color` è una stringa
   sola e tutti i valori osservati sono singoli. Se Bandai ne pubblicasse uno,
   servirebbe toccare anche il parser, non solo il costruttore.
3. **Le due eccezioni al limite di 4** sono riconosciute dal testo delle
   abilità. Se ne uscisse una terza con una formulazione diversa, il blocco
   sarebbe di nuovo sbagliato senza che nulla lo segnali.
