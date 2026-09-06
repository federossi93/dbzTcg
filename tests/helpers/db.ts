import { prisma } from '@/lib/prisma'

/**
 * Rete di sicurezza: se il cablaggio dell'ambiente dovesse mai rompersi, questi
 * test cancellerebbero il catalogo di sviluppo. Meglio fallire rumorosamente.
 */
export function assertTestDatabase(): void {
  const url = process.env.DATABASE_URL ?? ''
  let nome = ''
  try {
    nome = new URL(url).pathname.replace(/^\//, '')
  } catch {
    nome = ''
  }
  if (nome !== 'dbztcg_test') {
    throw new Error(
      `I test svuotano il database, ma DATABASE_URL punta a "${url || '(non impostata)'}", ` +
        'che non è quello di test. Mi fermo invece di cancellare il catalogo.',
    )
  }
}

export async function reset() {
  assertTestDatabase()
  await prisma.faceTrait.deleteMany()
  await prisma.cardImage.deleteMany()
  await prisma.cardFace.deleteMany()
  await prisma.card.deleteMany()
  await prisma.trait.deleteMany()
  await prisma.set.deleteMany()
}
