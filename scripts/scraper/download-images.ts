import { access, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { prisma } from '../../src/lib/prisma'
import { mapLimit, MAX_CONCURRENCY, USER_AGENT } from './http'

const PUBLIC_DIR = join('public', 'cards')

export function localPathFor(sourceUrl: string): string {
  const fileName = sourceUrl.split('/').pop()
  if (!fileName) throw new Error(`URL immagine non valido: ${sourceUrl}`)
  return `/cards/${fileName}`
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

export async function downloadImages(): Promise<{ scaricate: number; saltate: number; fallite: string[] }> {
  await mkdir(PUBLIC_DIR, { recursive: true })

  const images = await prisma.cardImage.findMany({ select: { id: true, sourceUrl: true } })

  let scaricate = 0
  let saltate = 0
  const fallite: string[] = []

  await mapLimit(images, MAX_CONCURRENCY, async (img) => {
    const publicPath = localPathFor(img.sourceUrl)
    const diskPath = join('public', publicPath.replace(/^\//, ''))

    if (await exists(diskPath)) {
      await prisma.cardImage.update({ where: { id: img.id }, data: { localPath: publicPath } })
      saltate++
      return
    }

    const res = await fetch(img.sourceUrl, { headers: { 'user-agent': USER_AGENT } })
    if (!res.ok) {
      console.warn(`immagine non scaricata (HTTP ${res.status}): ${img.sourceUrl}`)
      fallite.push(img.sourceUrl)
      return
    }

    await writeFile(diskPath, Buffer.from(await res.arrayBuffer()))
    await prisma.cardImage.update({ where: { id: img.id }, data: { localPath: publicPath } })
    scaricate++
  })

  return { scaricate, saltate, fallite }
}

if (process.argv[1]?.endsWith('download-images.ts')) {
  downloadImages()
    .then(async (r) => {
      console.log(`immagini scaricate: ${r.scaricate}, già presenti: ${r.saltate}`)
      if (r.fallite.length > 0) {
        console.log(`${r.fallite.length} immagini non scaricate:`)
        for (const url of r.fallite) console.log(`  ${url}`)
      }
      await prisma.$disconnect()
    })
    .catch(async (err) => {
      console.error(err)
      await prisma.$disconnect()
      process.exit(1)
    })
}
