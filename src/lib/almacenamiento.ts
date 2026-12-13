import 'server-only'
import fs from 'node:fs/promises'
import path from 'node:path'
import { EXT_POR_MIME, MAX_FILE_BYTES, RE_FOTO, matchesMagicBytes } from './imagenes'

export const UPLOAD_ROOT = process.env.UPLOAD_DIR || '/data/uploads'

export type Carpeta = 'puntos' | 'reportes' | 'verificaciones'

const PREFIJO = '/api/uploads/'

export function archivoDeForm(formData: FormData, key: string): File | null {
  const f = formData.get(key)
  return f instanceof File && f.size > 0 ? f : null
}

// Valida tipo, tamaño y firma, y escribe el archivo. Nunca sobrescribe uno existente (flag 'wx').
export async function guardarImagen(file: File, relativa: string): Promise<{ url?: string; error?: string }> {
  if (!RE_FOTO.test(relativa)) return { error: 'Ruta inválida.' }
  const ext = EXT_POR_MIME[file.type]
  if (!ext || !relativa.endsWith(`.${ext}`)) return { error: 'Formato no permitido. Usa JPG, PNG o WebP.' }
  if (file.size > MAX_FILE_BYTES) return { error: 'La imagen supera el máximo de 5 MB.' }

  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!matchesMagicBytes(bytes, file.type))
    return { error: 'El contenido del archivo no corresponde a una imagen válida.' }

  const destino = path.join(UPLOAD_ROOT, relativa)
  try {
    await fs.mkdir(path.dirname(destino), { recursive: true })
    await fs.writeFile(destino, bytes, { flag: 'wx' })
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') return { error: 'Esa foto ya fue subida.' }
    console.error('Error al escribir la foto:', e)
    return { error: 'No se pudo guardar la foto.' }
  }
  return { url: PREFIJO + relativa }
}

export function subirImagen(file: File, carpeta: Carpeta) {
  return guardarImagen(file, `${carpeta}/${crypto.randomUUID()}.${EXT_POR_MIME[file.type]}`)
}

export function rutaDesdeUrl(url: string | null): string | null {
  if (!url?.startsWith(PREFIJO)) return null
  const relativa = url.slice(PREFIJO.length)
  return RE_FOTO.test(relativa) ? path.join(UPLOAD_ROOT, relativa) : null
}

export async function borrarImagenPorUrl(url: string | null) {
  const ruta = rutaDesdeUrl(url)
  if (ruta) await fs.unlink(ruta).catch(() => {})
}
