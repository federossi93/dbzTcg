import { expect, test } from 'vitest'
import { en } from '@/lib/testi/en'
import { it as testi } from '@/lib/testi/it'

type Nodo = Record<string, unknown>

/** Percorre un dizionario restituendo i percorsi delle foglie: `area.chiave`. */
function chiavi(o: Nodo, prefisso = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) => {
    const percorso = prefisso ? `${prefisso}.${k}` : k
    return v && typeof v === 'object' ? chiavi(v as Nodo, percorso) : [percorso]
  })
}

function valore(o: Nodo, percorso: string): unknown {
  return percorso.split('.').reduce<unknown>((acc, k) => (acc as Nodo)[k], o)
}

/**
 * `tsc` copre già le chiavi mancanti — è la guardia principale — ma non vede
 * una stringa vuota, né una funzione inglese che ignora un parametro, né una
 * frase italiana copiata e mai tradotta. Questi quattro test sì.
 */
test('i due dizionari hanno la stessa forma', () => {
  expect(chiavi(en)).toEqual(chiavi(testi))
})

test('nessuna stringa è vuota', () => {
  for (const dizionario of [testi, en]) {
    for (const percorso of chiavi(dizionario)) {
      const v = valore(dizionario, percorso)
      if (typeof v === 'string') expect(v.trim(), percorso).not.toBe('')
    }
  }
})

/**
 * TypeScript accetta in `en.ts` una funzione con MENO parametri di quella
 * italiana: è la regola standard sulle firme. Un'arità minore è però
 * legittima quando la frase inglese non usa davvero quel valore, quindi si
 * controlla `<=` e si vieta solo il caso impossibile.
 */
test('nessuna funzione inglese chiede più argomenti di quella italiana', () => {
  for (const percorso of chiavi(testi)) {
    const a = valore(testi, percorso)
    if (typeof a !== 'function') continue
    const b = valore(en, percorso)
    expect(typeof b, percorso).toBe('function')
    expect((b as (...x: unknown[]) => unknown).length, percorso).toBeLessThanOrEqual(
      (a as (...x: unknown[]) => unknown).length,
    )
  }
})

/**
 * La rete che prende quello che nessun altro controllo vede: una stringa
 * copiata dall'italiano e mai tradotta, anche dentro un `aria-label` che a
 * schermo non si legge. Sono parole che in inglese non compaiono mai, nemmeno
 * dentro un nome proprio di Bandai.
 */
const SPIA =
  /\b(carte|carta|mazzo|mazzi|già|nessun|nessuna|questi|questa|della|dello|perché|tuo|serve|servono|almeno|copie|copia|colore|cambia|annulla|chiudi|legale|elimina|elimino|aggiungi|togli|nuovo|scegli|aspetta|dettagli|potenza|abilità|espansione|azzera|filtri|indietro|riprovare|ricarica|massimo)\b/i

test('in inglese non resta testo italiano', () => {
  for (const percorso of chiavi(en)) {
    const v = valore(en, percorso)
    if (typeof v === 'string') expect(SPIA.test(v), `${percorso}: «${v}»`).toBe(false)
  }
})

/**
 * Le frasi delle regole sono funzioni, quindi il controllo sulle parole spia
 * non le vede: vanno chiamate. Un caso per ogni ramo delle due unioni, così
 * un ramo aggiunto in futuro e non tradotto viene fuori qui.
 */
test('anche le frasi delle regole sono tradotte', () => {
  const motivi = [
    { regola: 'mazzoPieno', max: 60 },
    { regola: 'colore', colore: 'Blue' },
    { regola: 'colore', colore: null },
    { regola: 'dragonBall', max: 7 },
    { regola: 'copie', max: 4, cardNo: 'FB01-020' },
  ] as const
  const problemi = [
    { regola: 'serveLeader' },
    { regola: 'minime', min: 50, n: 12 },
    { regola: 'massime', max: 60, n: 61 },
  ] as const

  for (const m of motivi) {
    expect(testi.regole.motivo(m), JSON.stringify(m)).not.toBe(en.regole.motivo(m))
    expect(SPIA.test(en.regole.motivo(m)), JSON.stringify(m)).toBe(false)
  }
  for (const p of problemi) {
    expect(testi.regole.problema(p), JSON.stringify(p)).not.toBe(en.regole.problema(p))
    expect(SPIA.test(en.regole.problema(p)), JSON.stringify(p)).toBe(false)
  }
})

/**
 * Le funzioni non si leggono: vanno chiamate. Senza questo, una frase come
 * `togliCopia: (n) => \`Togli una copia di ${n}\`` rimasta in italiano
 * passerebbe indisturbata — il controllo sulle stringhe non la vede, e `tsc`
 * nemmeno, perché il tipo è giusto.
 *
 * Gli argomenti sono finti di proposito: le frasi li interpolano e basta.
 * Si chiama con `true` e con `false` perché alcune scelgono fra due rami.
 */
test('anche le frasi che sono funzioni sono tradotte', () => {
  const chiamate: string[] = []

  for (const percorso of chiavi(en)) {
    const f = valore(en, percorso)
    if (typeof f !== 'function') continue
    const quanti = (f as (...x: unknown[]) => string).length
    for (const finto of [true, false, 'X', 7]) {
      const reso = (f as (...x: unknown[]) => string)(...Array<unknown>(quanti).fill(finto))
      expect(SPIA.test(reso), `${percorso}(${String(finto)}): «${reso}»`).toBe(false)
      chiamate.push(percorso)
    }
  }

  // Se un giorno le funzioni sparissero dal dizionario, questo test passerebbe
  // a vuoto senza dirlo: il conteggio lo impedisce.
  expect(new Set(chiamate).size).toBeGreaterThan(12)
})
