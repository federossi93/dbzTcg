import pg from 'pg'

const VECCHIO = 'https://iag2srp2hbgkdany.public.blob.vercel-storage.com/'
const NUOVO = 'https://pub-d429f268d7ad42bdb54afe45b0bf97c8.r2.dev/'

const url = process.env.PROD_DATABASE_URL
if (!url) throw new Error('Manca PROD_DATABASE_URL in .env.local')

const applica = process.argv.includes('--apply')
const db = new pg.Client({ connectionString: url })
await db.connect()

const { rows } = await db.query(
  `SELECT count(*) FILTER (WHERE "localPath" LIKE $1 || '%') AS da_cambiare,
          count(*) FILTER (WHERE "localPath" LIKE $2 || '%') AS gia_r2,
          count(*) AS totale
   FROM "CardImage"`,
  [VECCHIO, NUOVO],
)
console.log(rows[0])

if (applica) {
  const res = await db.query(
    `UPDATE "CardImage" SET "localPath" = $2 || substr("localPath", length($1) + 1)
     WHERE "localPath" LIKE $1 || '%'`,
    [VECCHIO, NUOVO],
  )
  console.log(`aggiornate: ${res.rowCount}`)
} else {
  console.log('prova a vuoto: aggiungi --apply per scrivere')
}
await db.end()
