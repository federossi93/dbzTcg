import { expect, test } from 'vitest'
import archivio from '@/lib/traduzioni/frasi.json'
import { verifica } from '@/lib/traduzioni/verifica'

/**
 * È il test che tiene onesti i lotti: ogni voce aggiunta passa dal validatore
 * appena qualcuno lancia `npm test`, non quando qualcuno si ricorda di
 * controllare. Con 1.865 voci da scrivere a mano, l'alternativa è accorgersi
 * di un termine reso in due modi diversi al lotto 40.
 */
test('ogni voce dell archivio è strutturalmente compatibile con l originale', () => {
  const guasti = Object.entries(archivio as Record<string, string>)
    .map(([en, it]) => ({ en, problemi: verifica(en, it) }))
    .filter((v) => v.problemi.length > 0)
    // Il messaggio deve dire cosa correggere, non solo che qualcosa non va.
    .map((g) => `${g.en.slice(0, 60)}… → ${g.problemi.join('; ')}`)

  expect(guasti).toEqual([])
})
