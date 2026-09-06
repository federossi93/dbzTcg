# dbzTcg — Catalogo carte Fusion World

Un catalogo personale delle carte del Dragon Ball Super Card Game Fusion World, costruito
scaricando i dati dal sito ufficiale Bandai. Il catalogo si consulta come sito web, una pagina
per espansione.

## Prerequisiti

- Docker (per PostgreSQL 17)
- Node.js (versione compatibile con Next.js 16 / TypeScript ~6)

## Primo avvio

```bash
docker compose up -d              # avvia il database in locale
npx prisma migrate deploy         # crea lo schema sul database dbztcg
```

I test usano un database SEPARATO (`dbztcg_test`), per non rischiare mai di svuotare il
catalogo. Va creato una sola volta:

```bash
docker compose exec db psql -U dbztcg -c "CREATE DATABASE dbztcg_test OWNER dbztcg;"
DATABASE_URL="postgresql://dbztcg:dbztcg@localhost:5432/dbztcg_test?schema=public" npx prisma migrate deploy
```

## La pipeline di ingestione

```bash
npm run ingest
```

Esegue in sequenza sei fasi:

1. **`ingest:sets`** — legge il menu filtri del sito e salva le espansioni (set) note.
2. **`ingest:cards`** — per ogni set, legge l'elenco carte e registra ogni carta e la sua
   immagine base.
3. **`ingest:details`** — per ogni carta, legge la pagina di dettaglio e ne salva le facce
   (potere, costo, skill, tratti...), i prodotti di provenienza e le immagini di eventuali
   varianti alt-art.
4. **`ingest:codes`** — aggiorna gli ID interni necessari per importare i mazzi nel client
   digitale, usando il feed pubblico di DeckPlanet.
5. **`ingest:images`** — scarica su disco (`public/cards`) i file immagine non ancora
   presenti.
6. **`verify`** — confronta quanto salvato nel database con quanto dichiarato dal sito e
   stampa un rendiconto di completezza.

### Aggiornare il catalogo quando esce una nuova espansione

Basta rilanciare `npm run ingest`. Le pagine **indice** (menu filtri ed elenco carte per set)
vengono sempre rilette dal sito, quindi un nuovo set o una nuova carta in un set esistente
vengono scoperti automaticamente. Le pagine di **dettaglio** restano invece in cache per
sempre, deliberatamente: i dati stampati su una carta già pubblicata non cambiano, quindi non
c'è motivo di rifare quelle ~2500 richieste a ogni esecuzione.

## Leggere l'output di `verify`

Per ogni set, una riga:

- **`ok`** — tutte le voci dichiarate dal sito sono presenti nel database.
- **`SKIP`** — set non enumerabile: il sito rifiuta di elencarlo (vedi sotto). Non è un
  fallimento, è un limite noto e documentato.
- **`DIFF`** — c'è una discrepanza: voci mancanti nel database, oppure il numero di voci
  estratte non coincide con quello dichiarato dal sito (segno di un parser che non riconosce
  più il markup). `verify` esce con codice diverso da zero.

In coda, `verify` controlla anche che ogni immagine registrata esista davvero su disco, e
segnala eventuali carte prive di dati di dettaglio non riconducibili ai due casi noti sotto.

## Due lacune note

- **Release Event Pack (`EVENT`)**: il sito rifiuta di elencare questa categoria (troppi
  risultati per la sua ricerca). `verify` la segna `SKIP`, non `DIFF`.
- **`FP-022` e `FP-023`**: la pagina di dettaglio di queste due carte è vuota sul sito
  ufficiale. Sono state verificate una a una; restano senza facce nel database e `verify` le
  segnala come avviso permanente, non come errore.

## Backup

Il catalogo vive interamente nel volume Docker `pgdata`: un `docker compose down -v`, o
qualunque incidente al container, lo cancella per sempre — ricostruirlo richiede rifare
~2600 richieste al sito. Prima di operazioni rischiose sul container, esegui:

```bash
npm run backup
```

Scrive un dump in `backups/dbztcg-AAAA-MM-GG.sql` (cartella esclusa da git).

## Sviluppo

```bash
npm run dev
```

Il catalogo è consultabile su `http://localhost:3000`, con una pagina per espansione.

## Test

```bash
npm test
```

I test usano `dbztcg_test`, mai il database di sviluppo: ogni test svuota le tabelle prima di
girare, e una rete di sicurezza (`assertTestDatabase`, applicata come `setupFile` di Vitest)
blocca l'esecuzione se `DATABASE_URL` non punta a quel database.
