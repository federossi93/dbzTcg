import { expect, test } from 'vitest'
import { urlCardmarket } from '@/lib/cardmarket'

/**
 * Per seriale e non per nome: `FB01-001` individua una carta sola, «Son Goku»
 * ne individua decine. Vale anche per le due promo senza scheda pubblicata,
 * che un nome non ce l'hanno affatto.
 */
test('cerca per seriale', () => {
  expect(urlCardmarket('FB01-001')).toBe(
    'https://www.cardmarket.com/en/DragonBallSuper/Products/Search?searchString=FB01-001',
  )
  expect(urlCardmarket('FP-022')).toContain('searchString=FP-022')
})
