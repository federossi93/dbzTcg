import { assertTestDatabase } from './db'

// Eseguito una volta per ogni file di test, prima di qualunque test in quel
// file. Rete di sicurezza strutturale: prima, `assertTestDatabase()` era
// raggiungibile solo passando da `reset()`, quindi un futuro test che scrive
// nel database senza chiamare `reset()` per primo non era protetto.
assertTestDatabase()
