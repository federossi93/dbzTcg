import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { mapLimit } from './scraper/http'

const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env
if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
  throw new Error('Mancano variabili R2_* in .env.local')
}

const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
})

async function exists(Key: string): Promise<boolean> {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: R2_BUCKET, Key }))
    return true
  } catch {
    return false
  }
}

const dir = join('public', 'cards')
const files = (await readdir(dir)).filter((f) => f.endsWith('.webp'))
let caricate = 0
let saltate = 0
const fallite: string[] = []

await mapLimit(files, 8, async (file) => {
  const Key = `cards/${file}`
  try {
    if (await exists(Key)) return void saltate++
    await s3.send(
      new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key,
        Body: await readFile(join(dir, file)),
        ContentType: 'image/webp',
        // Un file scaricato non cambia mai (stessa logica di minimumCacheTTL).
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    )
    caricate++
  } catch (e) {
    fallite.push(`${file}: ${(e as Error).message}`)
  }
})

console.log({ totale: files.length, caricate, saltate, fallite: fallite.length })
fallite.forEach((f) => console.log(' ', f))
