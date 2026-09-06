import { expect, test } from 'vitest'
import { posiziona } from '@/lib/anteprima'

const carta = (x: number, y: number) => ({ left: x, right: x + 200, top: y, bottom: y + 280 })
const finestra = { larghezza: 1440, altezza: 900 }
const pannello = { larghezza: 460, altezza: 360 }

test('di norma il pannello sta a destra della carta', () => {
  const p = posiziona(carta(100, 200), pannello, finestra)
  expect(p.sinistra).toBeGreaterThan(300)
})

/** Sulle carte dell'ultima colonna a destra non c'è spazio: si ribalta. */
test('se a destra non ci sta, passa a sinistra', () => {
  const p = posiziona(carta(1200, 200), pannello, finestra)
  expect(p.sinistra + pannello.larghezza).toBeLessThanOrEqual(1200)
})

/**
 * Una carta stretta fra i due bordi non lascia spazio da nessun lato: meglio
 * un pannello che copre la carta che uno mezzo fuori schermo.
 */
test('senza spazio da nessun lato resta dentro la finestra', () => {
  const p = posiziona(carta(500, 200), pannello, { larghezza: 700, altezza: 900 })
  expect(p.sinistra).toBeGreaterThanOrEqual(0)
  expect(p.sinistra + pannello.larghezza).toBeLessThanOrEqual(700)
})

test('in verticale il pannello non esce mai dalla finestra', () => {
  for (const y of [-50, 0, 400, 860]) {
    const p = posiziona(carta(100, y), pannello, finestra)
    expect(p.alto, `y=${y}`).toBeGreaterThanOrEqual(0)
    expect(p.alto + pannello.altezza, `y=${y}`).toBeLessThanOrEqual(finestra.altezza)
  }
})

/** Un pannello più alto della finestra non può stare dentro: si àncora in alto. */
test('un pannello più alto della finestra parte dal bordo superiore', () => {
  const p = posiziona(carta(100, 400), { larghezza: 460, altezza: 1200 }, finestra)
  expect(p.alto).toBe(0)
})
