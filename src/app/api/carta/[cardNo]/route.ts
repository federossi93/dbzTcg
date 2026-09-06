import { schedaCarta } from '@/lib/queries/carta'

/** La scheda di una carta, chiesta dall'anteprima quando ci passi sopra. */
export async function GET(_: Request, { params }: { params: Promise<{ cardNo: string }> }) {
  const { cardNo } = await params
  const scheda = await schedaCarta(decodeURIComponent(cardNo))
  return scheda ? Response.json(scheda) : new Response(null, { status: 404 })
}
