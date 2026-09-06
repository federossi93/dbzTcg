import { GLOSSARIO, RESIDUI_INGLESI } from './glossario'

// I nomi propri portano numeri che fanno parte del nome (<Android 17>,
// <Gamma 2 : SH>) e che l'italiano riordina insieme al nome. Vanno tolti prima
// di contare, o riordinare <Android 17> — riordino dichiarato legittimo poche
// righe più sotto — farebbe scattare un allarme falso.
const senzaNomi = (t: string) => t.replace(/<[^>]*>|《[^》]*》/g, ' ')
const numeri = (t: string) => senzaNomi(t).match(/\d[\d,]*/g) ?? []
const etichette = (t: string) => t.match(/\[[^\]]+\]/g) ?? []
const nomiPropri = (t: string) => t.match(/<[^>]*>|《[^》]*》/g) ?? []
const parentesi = (t: string) => (t.match(/\(/g) ?? []).length

const mostra = (v: string[]) => (v.length ? v.join(', ') : 'nessuno')

/**
 * Nessuno di questi controlli sa se la traduzione è *giusta*: sanno dire se è
 * strutturalmente incompatibile con l'originale, che è dove finiscono quasi
 * tutti gli errori veri — una clausola saltata, un numero copiato male, un
 * termine reso in due modi, una riga lasciata a metà. Il resto lo deve
 * leggere una persona, e il piano prevede quel passo.
 */
export function verifica(inglese: string, italiano: string): string[] {
  const problemi: string[] = []

  // Una riga incollata identica dall'inglese passava tutti gli altri controlli:
  // numeri, etichette e nomi propri combaciano per definizione.
  if (inglese.trim() === italiano.trim()) problemi.push('la traduzione è identica all originale')

  if (numeri(inglese).join(',') !== numeri(italiano).join(','))
    problemi.push(`numeri diversi: ${mostra(numeri(inglese))} → ${mostra(numeri(italiano))}`)

  // Le etichette restano in inglese dentro il valore memorizzato: la loro resa
  // è un passo separato, al render.
  if (etichette(inglese).join('') !== etichette(italiano).join(''))
    problemi.push(`etichette diverse: ${mostra(etichette(inglese))} → ${mostra(etichette(italiano))}`)

  // Confronto per insieme, non per sequenza: l'italiano riordina
  // legittimamente («《Saiyan》-only <Son Goku>» → «un <Son Goku> solo-《Saiyan》»),
  // e segnalarlo ogni volta insegnerebbe a ignorare il validatore. Quello che
  // deve restare vero è che nessun nome proprio sia perso, aggiunto o riscritto.
  const ordinati = (t: string) => [...nomiPropri(t)].sort()
  if (ordinati(inglese).join('') !== ordinati(italiano).join(''))
    problemi.push(`nomi propri diversi: ${mostra(ordinati(inglese))} → ${mostra(ordinati(italiano))}`)

  if (parentesi(inglese) !== parentesi(italiano))
    problemi.push(`parentesi diverse: ${parentesi(inglese)} → ${parentesi(italiano)}`)

  for (const voce of GLOSSARIO)
    if (voce.en.test(inglese) && !voce.it.test(italiano))
      problemi.push(`glossario: "${voce.nome}" richiede "${voce.it.source.replace(/\\b/g, '')}"`)

  // Nomi propri ed etichette sono inglesi per definizione: vanno tolti prima
  // di cercare residui, o ogni <Master Roshi> sembrerebbe una svista.
  const residuo = italiano.replace(/<[^>]*>|《[^》]*》|\[[^\]]+\]/g, ' ').match(RESIDUI_INGLESI)
  if (residuo) problemi.push(`residuo inglese: ${residuo[0]}`)

  return problemi
}
