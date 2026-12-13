import { NextResponse } from 'next/server'
import { guardarImagen } from '@/lib/almacenamiento'
import { MAX_FILE_BYTES } from '@/lib/imagenes'
import { leerTicket } from '@/lib/ticket'

const error = (mensaje: string, status: number) => NextResponse.json({ error: mensaje }, { status })

// Recibe la foto de un reporte público. Solo acepta un ticket emitido por solicitarSubida.
export async function POST(req: Request) {
  // Rechaza cuerpos enormes (o de tamaño desconocido) antes de cargarlos en memoria.
  const largo = Number(req.headers.get('content-length'))
  if (!largo || largo > MAX_FILE_BYTES + 100_000) return error('La imagen supera el máximo de 5 MB.', 413)

  const formData = await req.formData().catch(() => null)
  if (!formData) return error('Solicitud inválida.', 400)

  const ruta = leerTicket(String(formData.get('ticket') ?? ''))
  if (!ruta?.startsWith('reportes/')) return error('La sesión de subida expiró. Envía el reporte de nuevo.', 401)

  const file = formData.get('file')
  if (!(file instanceof File) || file.size <= 0) return error('Falta la foto.', 400)

  const res = await guardarImagen(file, ruta)
  return res.error ? error(res.error, 400) : NextResponse.json({ ok: true })
}
