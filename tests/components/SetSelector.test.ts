import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'

// `SetSelector` è un client component ('use client') che chiama useRouter()
// da 'next/navigation'. Fuori da un albero App Router quell'hook lancia,
// quindi va mockato per poter renderizzare il componente in isolamento.
// Non esiste nel progetto un'infrastruttura di component-testing (niente
// jsdom, niente @testing-library): qui si usa `react-dom/server`, già una
// dipendenza di produzione, per ottenere il markup HTML reale che il
// componente produce e ispezionarlo — lo stesso livello controllato "a mano"
// con il dev server, ma senza introdurre un browser-testing harness nuovo.
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }) }))

const { default: SetSelector } = await import('@/components/SetSelector')
const { ProvvistaLingua } = await import('@/lib/lingua')

/**
 * Il componente legge le proprie etichette dal contesto della lingua: fuori
 * dal provider non esiste, come in pagina. Renderlo dentro è più fedele che
 * dare al contesto un ripiego che nasconderebbe l'errore vero.
 */
const rendi = (props: { sets: typeof sets; current: string }) =>
  renderToStaticMarkup(
    createElement(ProvvistaLingua, { lingua: 'it', children: createElement(SetSelector, props) }),
  )

const sets = [
  { code: 'FB01', name: 'Awakened Pulse' },
  { code: 'FB02', name: 'Rise of the Unison Warrior' },
]

// Il selettore è un dropdown custom chiuso a riposo: la lista non è nel
// markup iniziale, quindi ciò che si verifica è l'etichetta del pulsante —
// l'unica cosa che il visitatore legge finché non lo apre.
function etichettaPulsante(html: string) {
  const button = html.match(/<button\b[^>]*>([\s\S]*?)<\/button>/)?.[1] ?? ''
  return button.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

/**
 * Caso reale del difetto: EVENT non compare in `sets` (listSets lo esclude
 * perché non ha stampe FRONT), ma la pagina /espansioni/event passa
 * `current="EVENT"`. Il pulsante deve comunque dichiarare EVENT: se ripiegasse
 * sulla prima voce elencata (FB01) mentirebbe su quale set è in vista.
 */
test('con un current non presente in sets, il pulsante mostra comunque quel codice', () => {
  const html = rendi({ sets, current: 'EVENT' })

  // La pagina non passa il nome del set (solo il codice): senza di esso in
  // SetSelector, il codice da solo è l'etichetta corretta per il fallback.
  expect(etichettaPulsante(html)).toBe('EVENT')
  expect(etichettaPulsante(html)).not.toContain('FB01')
})

/**
 * Caso normale: quando `current` è un set effettivamente elencato, il pulsante
 * mostra codice e nome di quel set.
 */
test('con un current presente in sets, il pulsante mostra codice e nome', () => {
  const html = rendi({ sets, current: 'FB01' })

  expect(etichettaPulsante(html)).toBe('FB01 Awakened Pulse')
})
