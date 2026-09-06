import 'dotenv/config'
import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // I test di integrazione condividono UN SOLO database e svuotano le stesse
    // tabelle prima di ogni caso. Con il parallelismo fra file di Vitest si
    // cancellano i dati a vicenda e la suite fallisce a intermittenza: una
    // suite instabile è peggio di nessuna suite, perché insegna a ignorare il
    // rosso. I test dei parser sono puri e velocissimi, quindi il costo di
    // eseguire i file in sequenza è trascurabile.
    fileParallelism: false,
    // I test di integrazione svuotano le tabelle prima di ogni caso, quindi
    // devono girare su un database DEDICATO: puntarli su quello di sviluppo
    // significherebbe cancellare il catalogo a ogni `npm test`.
    // dotenv non sovrascrive una variabile già impostata, quindi questo valore
    // vince su quello di .env quando i moduli vengono importati.
    env: {
      DATABASE_URL: 'postgresql://dbztcg:dbztcg@localhost:5432/dbztcg_test?schema=public',
    },
    // Rete di sicurezza strutturale: `assertTestDatabase()` finora era
    // raggiungibile solo passando da `reset()`. Un futuro test che scrive
    // senza chiamare `reset()` resterebbe scoperto. Qui gira una volta per
    // ogni file di test, prima che qualunque test in quel file possa toccare
    // il database.
    setupFiles: ['./tests/helpers/setup.ts'],
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
