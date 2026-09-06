# Il catalogo completo

**Data:** 2026-09-03
**Stato:** approvata

## Il problema

Quattro cose che il catalogo sa e non dice, più una che dice troppo.

1. **I combo non si vedono.** `comboPower` è in database per ogni faccia —
   555 Battle da 5000 e 791 da 10000, misurato — ma il riepilogo del mazzo
   dice solo «N Battle · N Extra · costo medio». In Fusion World i combo sono
   la difesa: un mazzo con pochi combo da 10000 si giudica al primo sguardo,
   e oggi quel primo sguardo non c'è.
2. **La pagina di un'espansione pesa troppo.** Manda al browser i testi delle
   abilità di ogni carta e le loro traduzioni, che si leggono solo aprendo la
   scheda. Misurato sui dati serializzati: FB01 126 kB, PROMO 612 kB, tutto il
   catalogo 2.904 kB. La stessa griglia senza i testi: 702 kB per l'INTERO
   catalogo, 37 kB per FB01.
3. **Ogni set è un silo.** Cercando «Broly» da FB01 si ottengono zero
   risultati e nessuno dice che nel catalogo ci sono 34 carte Broly, sparse in
   10 set. Il visitatore conclude che la carta non esiste.
4. **La collezione non si conta.** Le spunte di possesso esistono
   (`src/lib/collezione.ts`), ma non c'è un totale né un modo di vedere solo
   le carte che mancano. Per completare un set si scorre la griglia contando a
   mente.
5. **I filtri si fermano a colore, tipo e costo.** I 76 tratti sono
   normalizzati in tabella e mostrati nella scheda, ma non si può filtrare per
   tratto né cliccarli. La rarità è già nel carico e non ha un filtro. Il
   testo delle abilità non si può cercare affatto.

## Cosa si vuole ottenere

Il riepilogo del mazzo dice quanti combo ci sono e di che livello. La pagina
di un'espansione viaggia leggera e la scheda si fa dare i testi quando serve.
Il selettore offre «Tutte le espansioni»: una griglia con le 3.341 stampe
FRONT, con ricerca e filtri che valgono su tutto il catalogo. L'intestazione
dice «possedute N / M» e un filtro a tre stati mostra tutte, possedute o
mancanti. Si filtra per tratto, per rarità e per testo delle abilità.

## Decisioni

### I combo si contano per livello, non si sommano

Nel riepilogo, accanto a «N Battle · N Extra · costo medio», compare un
conteggio per ciascun livello di potenza combo presente nel mazzo:
«12 combo da 5.000 · 24 combo da 10.000».

Per livello e non come somma totale, perché è così che si ragiona giocando: i
combo da 10000 sono la difesa pesante e si contano a parte. La struttura è
`combo: { potenza: number; copie: number }[]` e non due campi fissi
`combo5000`/`combo10000`: il dato reale oggi ha due livelli, ma la funzione
non ha motivo di saperlo.

Le 215 Battle senza `comboPower` (misurato: le carte che non si possono
scartare in difesa) restano fuori dal conteggio invece di valere zero — lo
stesso principio del costo medio, dove le carte senza costo non abbassano la
media.

Serve un solo dato in più nel pool del costruttore: `potenzaCombo` in
`CartaDelPool` (`src/lib/queries/mazzo.ts`), un intero o `null` per carta.

### I testi delle abilità escono dal carico della griglia

`getSetWithCards` smette di selezionare `skills` (e quindi di calcolare
`skillsIt`), le facce BACK, `power`, `specifiedCost` e `obtainedFrom`. Alla
griglia arriva, per carta unica: seriale, rarità, tipo, nome, colore
(già derivato da `coloreDiFaccia`, che il costo specificato lo consuma sul
server), costo e i nomi dei tratti; per stampa: variante, immagine,
`isAlternate` e l'immagine del retro.

Misurato (JSON dei dati serializzati, con la scheda condivisa fra le stampe
della stessa carta come fa il serializzatore di React):

| Payload | Oggi | Dopo |
|---|---|---|
| FB01 (163 stampe) | 126 kB | 37 kB |
| PROMO (731 stampe) | 612 kB | 141 kB |
| Tutto il catalogo (3.341 stampe) | 2.904 kB | 702 kB |

Dei 702 kB, 50 kB sono i nomi dei tratti: viaggiano perché il filtro per
tratto ne ha bisogno su tutte le carte visibili, e sono l'unico indice che
costa poco. L'immagine del retro resta nel carico — 21 kB su tutto il
catalogo — perché appartiene alla STAMPA: l'alt-art di un Leader ha il proprio
retro, e `/api/carta/<cardNo>` conosce solo la stampa base.

La scheda di dettaglio (`CardDialog`) chiede i testi a `/api/carta/<cardNo>`,
che esiste già per l'anteprima del costruttore e risponde in ~890 byte e
~12 ms (misurato su FB01-001). Si riusa `chiedi()` di
`src/components/AnteprimaCarta.tsx`, cache di modulo compresa: una carta già
guardata nell'anteprima non si richiede nella scheda, e viceversa.

L'endpoint va esteso con ciò che la scheda mostra e l'anteprima no: rarità,
potenza combo, costo specificato e «si ottiene da». Su ogni faccia, perché il
retro Awakened ha la propria potenza.

Il costo visibile: aprire una scheda ora comporta una richiesta, con uno stato
di caricamento per statistiche, tratti e abilità. Nome, seriale, rarità e
illustrazione sono già nella griglia e compaiono subito; il resto arriva in
una dozzina di millisecondi su rete locale. È lo scambio già fatto
dall'anteprima del costruttore, e lì non si nota.

### «Tutte» è un'espansione come le altre

`/espansioni/tutte` risponde con le 3.341 stampe FRONT dichiarate dai 27 set
del selettore (28 in database, ma EVENT non ha mai dichiarato una stampa
FRONT e resta escluso da `listSets` com'è oggi). Ordinamento: per set
nell'ordine del selettore (tipo, poi codice), dentro il set per `posizione` —
la stessa lista ufficiale che ogni set già preserva, una dietro l'altra.

La voce «Tutte le espansioni» sta in cima al selettore. Il codice mostrato è
`TUTTE`; il nome è testo d'interfaccia e vive nel dizionario, non nel
database.

Nessuna query nuova di concetto: la stessa costruzione di `getSetWithCards`
con un `where` più largo (`listedInSetId: { not: null }`) e un `orderBy` sul
set dichiarante. Ricerca e filtri sono gli stessi della singola espansione,
perché sono client-side su ciò che è già in pagina: su 3.341 stampe il filtro
resta una scansione lineare, come oggi lo è sulle 731 di PROMO.

Il vicolo cieco si chiude dov'è: il messaggio «Nessuna carta corrisponde a
"Broly"» in un set guadagna un link «Cerca in tutte le espansioni» che porta a
`/espansioni/tutte?q=Broly`. La query passa nell'URL (`searchParams` lato
server, stato iniziale dei filtri lato client) — è l'unico filtro che serve
trasportare, perché è l'unico con cui si arriva a un vicolo cieco convinti che
la carta non esista. Verificato: 34 carte Broly in 10 set, zero in FB01.

### La collezione si conta dove si guarda

Nell'intestazione, accanto a «N carte · M stampe», compare
«possedute P / M». P è il numero di STAMPE possedute fra quelle in griglia —
l'identità di possesso è la stampa, non la carta, com'è già in
`collezione.ts` — così su «Tutte» il conteggio è il completamento dell'intero
catalogo.

Un filtro a tre stati — Tutte / Possedute / Mancanti — si affianca agli altri
gruppi. «Mancanti» è il caso d'uso vero: la lista della spesa di un set.

Due conseguenze tecniche:

- `collezione.ts` guadagna `useCollezione(): ReadonlySet<string>` accanto a
  `usePosseduta(id)`: il conteggio e il filtro hanno bisogno dell'insieme,
  non di un booleano per riquadro. Lo snapshot è il `Set` che
  `commutaPossesso` già sostituisce a ogni modifica, quindi
  `useSyncExternalStore` funziona senza pezzi nuovi.
- **L'intestazione dell'espansione passa a `CardBrowser`.** Oggi la rende la
  pagina server, ma «possedute P / M» vive in `localStorage`, quindi è client;
  e P si calcola dalle stampe, che la pagina passa già a `CardBrowser`.
  Renderla altrove significherebbe passare le stampe due volte — su «Tutte»,
  ~40 kB di seriali duplicati — o un portale. La pagina conserva l'occhiello e
  il guscio; titolo, conteggi e selettore li rende `CardBrowser`, che è
  comunque già il proprietario di tutto ciò che sta sotto. Sul server non
  esiste `localStorage`: lì P vale zero e il numero vero compare
  all'idratazione, come già fa il bagliore verde delle carte possedute.

### Tre filtri nuovi: rarità, tratto, testo

**Rarità.** È già nel carico. Chip come i colori, nell'ordine del gioco:
C · UC · R · SR · SCR · L · PR. Misurato: C 705, UC 415, R 352, SR 209,
PR 85, L 79, SCR 27, più 182 carte senza rarità che nessun chip seleziona
(sono raggiungibili non filtrando; un chip «senza rarità» è rumore per un
caso che nessuno cerca).

**Tratto.** 76 tratti distinti, tutti usati (misurato). Non chip — 76 chip
sono una parete — ma una tendina riusando `src/components/Tendina.tsx`, con
le voci dedotte dalle carte in griglia come già le altre opzioni. Selezione
multipla in OR, come i colori. Nella scheda della carta i tratti diventano
cliccabili: un click imposta quel tratto come filtro e chiude la scheda — il
percorso «che altre carte Saiyan ci sono?» diventa un gesto. **I nomi dei
tratti sono di Bandai e restano in inglese anche in italiano**, come i nomi
delle carte: `Saiyan` non diventa mai «Saiyan» tradotto, e il filtro
confronta il dato, non una resa.

**Testo delle abilità.** L'indice dei testi nelle due lingue pesa, misurato,
1.059 kB in JSON per carta unica (709 kB già normalizzato e concatenato): più
dell'intera griglia magra, quindi **non viaggia**. Cerca il server, con un
endpoint nuovo `/api/ricerca-testo?q=…` che risponde con i seriali delle
carte corrispondenti; il client li interseca con i filtri già attivi.

Come cerca il server — due strade misurate:

- `ILIKE` in Postgres sulle 2.052 facce FRONT (più le BACK dei Leader):
  7–12 ms a query. Funziona, **ma vede solo l'inglese**: le traduzioni
  italiane non stanno nel database, stanno in
  `src/lib/traduzioni/frasi.json`, indicizzate per riga inglese.
- Un indice in memoria sul server: seriale → testo normalizzato di tutte le
  righe, inglese E italiano (via `traduciRiga`). Costruzione 164 ms una
  volta per processo (133 di query, 31 di costruzione), poi ogni ricerca
  sotto il millisecondo. «pesca 2» trova 63 carte, «draw 2» le stesse 63,
  «when attacking» 339.

Si sceglie l'indice in memoria: non perché ILIKE sia lento — non lo è — ma
perché coprirebbe una lingua sola, e chi legge le abilità in italiano cerca in
italiano. La normalizzazione è la stessa `normalizza` della ricerca per nome:
minuscole, niente accenti, niente separatori, quindi «pesca 2» e «Pesca 2»
sono la stessa query. Sotto i 3 caratteri normalizzati l'endpoint risponde
vuoto: due lettere stanno dentro mezzo catalogo.

La conseguenza visibile va detta: **cercare per nome o seriale resta
istantaneo** — è un filtro sul carico già in pagina — mentre **cercare dentro
il testo costa una richiesta**, con un debounce di 300 ms sul campo dedicato.
Sono due campi separati apposta: uno risponde a ogni tasto, l'altro dopo una
pausa, e fonderli in uno solo renderebbe imprevedibile quale dei due
comportamenti si sta ottenendo.

L'indice vive per la durata del processo: dopo una re-ingestion dei dati va
riavviato il server. Accettato e annotato nel codice: la ingestion è già
un'operazione da server fermo.

### Le stringhe nuove seguono la regola dei dizionari

Ogni etichetta nuova — i gruppi Rarità/Tratto/Collezione, i tre stati del
possesso, «possedute P / M», «Tutte le espansioni», «Cerca in tutte le
espansioni», il placeholder della ricerca nel testo, il conteggio dei combo,
il caricamento della scheda — entra in `src/lib/testi/it.ts` E in
`src/lib/testi/en.ts`, o non compila: `en` è tipato `typeof it` ed è il
motivo per cui la regola non è disciplina ma `tsc`.

Restano in inglese, come da spec della lingua: nomi di carte ed espansioni,
seriali, colori, tipi di carta — e, da questa spec, i nomi dei tratti.

## Come si verifica

1. **`tsc` e la suite** — le chiavi dei dizionari, le forme dei tipi
   (`Riassunto`, `Filtri`, `Printing`, `SchedaCarta`), i test nuovi su
   `riassunto`, `filtra` e `cercaTesto`. I test girano sul database dedicato
   `dbztcg_test` e, come prescrive `AGENTS.md`, non incollano mai il testo
   integrale delle skill: asseriscono su righe inventate brevi, prefissi e
   conteggi.
2. **Le misure rifatte dopo** — lo script dei pesi rieseguito deve dare
   FB01 ≤ 40 kB e catalogo ≤ 750 kB; `curl` sulle pagine deve mostrare il
   calo corrispondente dell'HTML.
3. **Nel browser via CDP** (chrome-headless-shell, attese condizionali con
   `attendi`, mai a tempo fisso):
   - la scheda di FB01-001 mostra abilità, rarità e «si ottiene da» dopo il
     caricamento;
   - il riepilogo di un mazzo con combo mostra i conteggi nelle due lingue;
   - da FB01, «Broly» dà zero risultati con il link, e il link atterra su
     «Tutte» con la query già scritta e 34 carte trovate;
   - una spunta di possesso muove «possedute P / M» e i tre stati filtrano;
   - il filtro per tratto e la ricerca nel testo restringono la griglia, e
     «pesca 2» trova le stesse carte di «draw 2».

## Cosa resta fuori

- **La virtualizzazione della griglia.** 3.341 `<li>` con `next/image` (che
  già carica pigro) si tengono; se «Tutte» scorresse male, la virtualizzazione
  è la mossa successiva, non questa.
- **I filtri nell'URL**, salvo `?q=`. Trasportare tutto lo stato dei filtri è
  un lavoro a sé; `?q=` da solo chiude il vicolo cieco, che è il problema
  reale di oggi.
- **Un chip «senza rarità»** per le 182 carte che non ce l'hanno.
- **L'aggiornamento a caldo dell'indice dei testi.** Riavvio dopo la
  ingestion, annotato nel codice.
- **La sincronizzazione della collezione fra dispositivi.** Già esclusa in
  `collezione.ts`: servono un account e una tabella, non un filtro.
- **Combo e tratti nell'anteprima del costruttore.** L'endpoint ora li
  restituisce, ma l'anteprima resta com'è: mostrarli lì è una scelta di
  layout da fare guardandola, non un requisito di questo lavoro.
