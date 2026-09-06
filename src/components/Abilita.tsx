'use client'

import { useLingua, useTesti } from '@/lib/lingua'
import { famigliaEtichetta, originale, traduciEtichetteRiga } from '@/lib/traduzioni'

type Pezzo = { tipo: 'tag' | 'promemoria' | 'testo'; testo: string }

/**
 * Divide una riga di abilità in etichette, promemoria di regolamento e testo
 * normale. La scansione è lineare e tiene memoria di dove si trova, perché un
 * promemoria può contenere a sua volta un'etichetta — "(A maximum of 4 cards
 * with [Super Combo]...)" — e spezzarlo etichetta per etichetta farebbe
 * ricominciare il corsivo a metà frase.
 */

/**
 * Divide una riga di abilità in etichette, promemoria di regolamento e testo
 * normale. La scansione è lineare e tiene memoria di dove si trova, perché un
 * promemoria può contenere a sua volta un'etichetta — "(A maximum of 4 cards
 * with [Super Combo]...)" — e spezzarlo etichetta per etichetta farebbe
 * ricominciare il corsivo a metà frase.
 */
function analizza(testo: string): Pezzo[] {
  const pezzi: Pezzo[] = []
  let corrente = ''
  let dentroPromemoria = false

  const chiudi = () => {
    if (!corrente) return
    pezzi.push({ tipo: dentroPromemoria ? 'promemoria' : 'testo', testo: corrente })
    corrente = ''
  }

  for (let i = 0; i < testo.length; i++) {
    const carattere = testo[i]!
    if (carattere === '[') {
      const fine = testo.indexOf(']', i)
      if (fine > i) {
        chiudi()
        pezzi.push({ tipo: 'tag', testo: testo.slice(i + 1, fine) })
        i = fine
        continue
      }
    }
    if (carattere === '(') {
      chiudi()
      dentroPromemoria = true
    }
    corrente += carattere
    if (carattere === ')') {
      chiudi()
      dentroPromemoria = false
    }
  }
  chiudi()
  return pezzi
}

/**
 * Rende una riga di abilità come è stampata sulla carta: le etichette
 * diventano piastrine colorate per famiglia, il promemoria di regolamento
 * resta in corsivo. Il testo arriva già tradotto o già in originale — qui si
 * decide solo come appare.
 */
function Abilita({ testo, originale, compatto }: { testo: string; originale: boolean; compatto: boolean }) {
  const t = useTesti()
  return (
    <li className={`border-l-2 border-[var(--color-accent)] pl-3 leading-relaxed text-[var(--color-text-secondary)] ${
        compatto ? 'text-[13px]' : 'text-[15px]'
      }`}>
      {analizza(testo).map((pezzo, i) =>
        pezzo.tipo === 'tag' ? (
          <span key={i} className={`etichetta etichetta-${famigliaEtichetta(pezzo.testo)}`}>
            {pezzo.testo}
          </span>
        ) : (
          <span key={i} className={pezzo.tipo === 'promemoria' ? 'promemoria' : undefined}>
            {pezzo.testo}
          </span>
        ),
      )}
      {/* Una riga senza traduzione a disposizione resta in inglese: dirlo
          apertamente evita che sembri un difetto di resa. */}
      {originale ? (
        <span
          className="font-display ml-1.5 align-[0.1em] rounded border border-[var(--color-border-strong)] px-1 text-[10px] tracking-[0.1em] text-[var(--color-text-dim)]"
          title={t.carta.nonTradotta}
        >
          EN
        </span>
      ) : null}
    </li>
  )
}

/**
 * L'elenco delle abilità di una faccia, con la decisione sulla lingua.
 *
 * Sta qui e non nei chiamanti perché i chiamanti sono due — la scheda della
 * carta e l'anteprima del costruttore — e la regola è sottile: in italiano si
 * mostra la traduzione se c'è, altrimenti l'originale dichiarato tale; in
 * inglese si mostra l'originale INTERO, etichette comprese, perché un
 * originale a metà non è un originale.
 *
 * `skillsIt` viaggia allineata per indice a `skills`, con `null` dove la riga
 * non è tradotta.
 */
export default function RigheAbilita({
  skills,
  skillsIt,
  compatto = false,
}: {
  skills: string[]
  skillsIt: (string | null)[]
  compatto?: boolean
}) {
  const italiano = useLingua() === 'it'
  return (
    <ul className={compatto ? 'space-y-1.5' : 'space-y-2.5'}>
      {skills.map((skill, i) => {
        const tradotta = italiano ? (skillsIt[i] ?? null) : null
        const testo = italiano ? traduciEtichetteRiga(tradotta ?? originale(skill)) : originale(skill)
        // Indice e non testo: due righe di abilità identiche sulla stessa
        // faccia collidono su una chiave testuale.
        return <Abilita key={i} testo={testo} originale={italiano && !tradotta} compatto={compatto} />
      })}
    </ul>
  )
}
