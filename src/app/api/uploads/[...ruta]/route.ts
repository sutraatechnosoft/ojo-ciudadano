import fs from 'node:fs/promises'
import { rutaDesdeUrl } from '@/lib/almacenamiento'
import { MIME_POR_EXT } from '@/lib/imagenes'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ ruta: string[] }> }) {
  const relativa = (await params).ruta.join('/')
  const archivo = rutaDesdeUrl(`/api/uploads/${relativa}`)
  const bytes = archivo ? await fs.readFile(archivo).catch(() => null) : null
  if (!bytes) return new Response('No encontrada', { status: 404 })

  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': MIME_POR_EXT[relativa.split('.').pop()!],
      // Caché corta: una foto retirada debe dejar de verse pronto.
      'Cache-Control': 'public, max-age=3600',
    },
  })
}
