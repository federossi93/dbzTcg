import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from 'cheerio'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Mazzo } from '@/lib/mazzo'
import ElencoMazzi from '@/components/ElencoMazzi'

const stato = vi.hoisted(() => ({ mazzi: [] as Mazzo[] }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/lib/mazzi', () => ({ useMazzi: () => stato.mazzi, creaMazzo: vi.fn(), eliminaMazzo: vi.fn() }))
vi.mock('@/lib/lingua', async () => {
  const { it } = await import('@/lib/testi/it')
  return { useTesti: () => it }
})

const leader = [{ cardNo: 'FB01-001', nome: 'Son Goku', immagine: '/cards/FB01-001.webp' }]
const rendi = (carte = leader) => load(renderToStaticMarkup(createElement(ElencoMazzi, { leader: carte })))

beforeEach(() => {
  stato.mazzi = [{ id: 'prova', nome: 'Torneo rosso', leader: 'FB01-001', carte: { 'FB01-003': 2 }, creato: '', aggiornato: '' }]
})

test('nome del mazzo e immagine del Leader aprono lo stesso deck', () => {
  const $ = rendi()
  const link = $('a[href="/decks/prova"]')
  expect(link.text()).toContain('Torneo rosso')
  expect(link.text()).toContain('Son Goku')
  expect(link.text()).toContain('2 / 50')
  expect(link.find('img').attr('alt')).toBe('FB01-001 Son Goku')
  expect(link.find('img').attr('src')).toContain(encodeURIComponent('/cards/FB01-001.webp'))
  expect(link.find('button')).toHaveLength(0)
  expect($('button[aria-label="Elimina Torneo rosso"]')).toHaveLength(1)
})

test('un mazzo senza Leader conserva nome e segnaposto senza immagine rotta', () => {
  stato.mazzi[0]!.leader = ''
  const link = rendi()('a[href="/decks/prova"]')
  expect(link.text()).toContain('Torneo rosso')
  expect(link.text()).toContain('nessun Leader')
  expect(link.find('img')).toHaveLength(0)
  expect(link.find('svg')).toHaveLength(1)
})

test('un Leader non piu nel catalogo mantiene il proprio codice', () => {
  const link = rendi([])('a[href="/decks/prova"]')
  expect(link.text()).toContain('FB01-001')
  expect(link.find('img')).toHaveLength(0)
})

test('senza mazzi viene mostrato lo stato vuoto', () => {
  stato.mazzi = []
  const $ = rendi()
  expect($('body').text()).toContain('Non hai ancora nessun mazzo')
  expect($('a[href^="/decks/"]')).toHaveLength(0)
})
