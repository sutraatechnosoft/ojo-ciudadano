import fs from 'node:fs/promises'
import path from 'node:path'

export const MAX_FILE_BYTES = 5 * 1024 * 1024 // 5 MB
export const UPLOAD_ROOT = process.env.UPLOAD_DIR || '/data/uploads'

export const EXT_POR_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export const MIME_POR_EXT: Record<string, string> = Object.fromEntries(
  Object.entries(EXT_POR_MIME).map(([mime, ext]) => [ext, mime])
)

export function matchesMagicBytes(buf: Uint8Array, mime: string) {
  if (mime === 'image/jpeg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
  if (mime === 'image/png')
    return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => buf[i] === b)
  if (mime === 'image/webp')
    return (
      String.fromCharCode(...buf.slice(0, 4)) === 'RIFF' &&
      String.fromCharCode(...buf.slice(8, 12)) === 'WEBP'
    )
  return false
}

export function archivoDeForm(formData: FormData, key: string): File | null {
  const f = formData.get(key)
  return f instanceof File && f.size > 0 ? f : null
}

export async function subirImagen(
  file: File,
  carpeta: 'puntos' | 'reportes' | 'verificaciones'
): Promise<{ url?: string; error?: string }> {
  const ext = EXT_POR_MIME[file.type]
  if (!ext) return { error: 'Formato no permitido. Usa JPG, PNG o WebP.' }
  if (file.size > MAX_FILE_BYTES) return { error: 'La imagen supera el máximo de 5 MB.' }

  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!matchesMagicBytes(bytes, file.type))
    return { error: 'El contenido del archivo no corresponde a una imagen válida.' }

  const nombreArchivo = `${crypto.randomUUID()}.${ext}`
  const dirDestino = path.join(UPLOAD_ROOT, carpeta)
  const rutaCompleta = path.join(dirDestino, nombreArchivo)

  await fs.mkdir(dirDestino, { recursive: true })
  await fs.writeFile(rutaCompleta, bytes)

  return { url: `/api/uploads/${carpeta}/${nombreArchivo}` }
}

export function rutaDesdeUrl(url: string | null): string | null {
  if (!url) return null
  const prefijo = '/api/uploads/'
  const i = url.indexOf(prefijo)
  if (i === -1) return null
  const rel = decodeURIComponent(url.slice(i + prefijo.length))
  const resuelta = path.resolve(UPLOAD_ROOT, rel)
  const baseResuelta = path.resolve(UPLOAD_ROOT) + path.sep
  return resuelta.startsWith(baseResuelta) ? resuelta : null
}

export async function borrarImagenPorUrl(url: string | null) {
  const ruta = rutaDesdeUrl(url)
  if (!ruta) return
  try {
    await fs.unlink(ruta)
  } catch {
    // Ignorar si el archivo ya no existe
  }
}