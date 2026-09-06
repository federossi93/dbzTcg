import { prisma } from '../../src/lib/prisma'
import { mapLimit, MAX_CONCURRENCY, USER_AGENT } from './http'

const URL = 'https://api.deckplanet.net/cardsearch/fusion_world_cards'

export function parseDigitalCodes(payload: unknown): Map<string, string> {
  if (!payload || typeof payload !== 'object' || !Array.isArray((payload as { data?: unknown }).data)) {
    throw new Error('risposta degli ID digitali non valida')
  }

  const codes = new Map<string, string>()
  for (const row of (payload as { data: unknown[] }).data) {
    if (!row || typeof row !== 'object') continue
    const { card_number, digital_card_code } = row as Record<string, unknown>
    if (typeof card_number !== 'string' || typeof digital_card_code !== 'string' || !digital_card_code) continue
    codes.set(card_number.split('_')[0]!, digital_card_code)
  }
  return codes
}

export async function ingestDigitalCodes(
  fetchImpl: typeof fetch = fetch,
): Promise<{ ricevuti: number; aggiornati: number }> {
  const params = new URLSearchParams({
    filter: JSON.stringify({
      _and: [{ status: { _eq: 'published' } }, { variant_of: { id: { _null: true } } }],
    }),
    page: '1',
    search: '',
    deep: '{}',
    sort: 'card_number',
    isExactSearch: 'false',
    limit: '5000',
  })
  const response = await fetchImpl(`${URL}?${params}`, { headers: { 'user-agent': USER_AGENT } })
  if (!response.ok) throw new Error(`HTTP ${response.status} su ${URL}`)

  const codes = parseDigitalCodes(await response.json())
  const updates = await mapLimit([...codes], MAX_CONCURRENCY, async ([cardNo, digitalCode]) =>
    (await prisma.card.updateMany({ where: { cardNo }, data: { digitalCode } })).count,
  )
  return { ricevuti: codes.size, aggiornati: updates.reduce((sum, count) => sum + count, 0) }
}

if (process.argv[1]?.endsWith('ingest-digital-codes.ts')) {
  ingestDigitalCodes()
    .then(async ({ ricevuti, aggiornati }) => {
      console.log(`ID digitali ricevuti: ${ricevuti}, carte aggiornate: ${aggiornati}`)
      await prisma.$disconnect()
    })
    .catch(async (err) => {
      console.error(err)
      await prisma.$disconnect()
      process.exit(1)
    })
}
