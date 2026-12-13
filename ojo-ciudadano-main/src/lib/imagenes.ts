// Constantes y validaciones sin dependencias de Node: se puede importar desde el navegador.
export const MAX_FILE_BYTES = 5 * 1024 * 1024 // 5 MB

export const EXT_POR_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export const MIME_POR_EXT: Record<string, string> = Object.fromEntries(
  Object.entries(EXT_POR_MIME).map(([mime, ext]) => [ext, mime])
)

// Únicas rutas válidas dentro de la carpeta de fotos: <carpeta>/<uuid>.<ext>
export const RE_FOTO =
  /^(puntos|reportes|verificaciones)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/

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
