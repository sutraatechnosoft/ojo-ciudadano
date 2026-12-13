// Descarga las fotos que aún apuntan a Supabase Storage y actualiza sus URLs.
// Ejecutar donde esté montado el volumen de fotos. Se puede repetir sin riesgo.
import fs from 'node:fs/promises'
import path from 'node:path'
import pg from 'pg'

const raiz = process.env.UPLOAD_DIR || '/data/uploads'
const RE = /^https:\/\/[^/]+\.supabase\.co\/storage\/v1\/object\/public\/puntos-fotos\/((?:puntos|reportes|verificaciones)\/[0-9a-f-]{36}\.(?:jpg|png|webp))$/

const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
await db.connect()
let ok = 0
let fallos = 0

for (const columna of ['imagen_url', 'foto_verificacion_url']) {
  const { rows } = await db.query(`SELECT id, ${columna} AS url FROM public.puntos WHERE ${columna} LIKE 'http%'`)
  for (const { id, url } of rows) {
    try {
      const rel = url.match(RE)?.[1]
      if (!rel) throw new Error('URL no reconocida')
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const destino = path.join(raiz, rel)
      await fs.mkdir(path.dirname(destino), { recursive: true })
      await fs.writeFile(destino, Buffer.from(await res.arrayBuffer()))
      await db.query(`UPDATE public.puntos SET ${columna} = $1 WHERE id = $2`, [`/api/uploads/${rel}`, id])
      ok++
    } catch (e) {
      fallos++
      console.error(`Punto ${id} (${columna}): ${e.message}`)
    }
  }
}

await db.end()
console.log(`Fotos migradas: ${ok}. Con error: ${fallos}.`)
process.exit(fallos ? 1 : 0)
