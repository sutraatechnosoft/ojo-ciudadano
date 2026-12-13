'use server'

import fs from 'node:fs/promises'
import { query } from '@/lib/db'
import { permitirIntento } from '@/lib/limite'
import { leerPunto } from '@/lib/schemas'
import { verificarCaptcha } from '@/lib/captcha'
import { EXT_POR_MIME, MAX_FILE_BYTES, RE_FOTO } from '@/lib/imagenes'
import { rutaDesdeUrl } from '@/lib/almacenamiento'
import { emitirTicket, leerTicket } from '@/lib/ticket'
import type { FormState, SubidaState } from '@/lib/types'

const MAX_REPORTES_POR_HORA = 5

// PASO 1 (el navegador envía solo texto): valida, aplica captcha y límite, y devuelve un ticket
// que autoriza subir UNA foto a una ruta elegida por el servidor.
export async function solicitarSubida(formData: FormData): Promise<SubidaState> {
  if (String(formData.get('sitio_web') ?? '').trim() !== '') return { error: 'No se pudo procesar la solicitud.' }

  const parsed = leerPunto(formData)
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  const ext = EXT_POR_MIME[String(formData.get('mime') ?? '')]
  if (!ext) return { error: 'Formato no permitido. Usa JPG, PNG o WebP.' }
  const tamano = Number(formData.get('tamano'))
  if (!Number.isFinite(tamano) || tamano <= 0 || tamano > MAX_FILE_BYTES)
    return { error: 'La imagen supera el máximo de 5 MB.' }

  const errCaptcha = await verificarCaptcha(formData)
  if (errCaptcha) return { error: errCaptcha }

  // Falla cerrado: si no se puede comprobar el límite, se rechaza.
  try {
    if (!(await permitirIntento('reporte', MAX_REPORTES_POR_HORA)))
      return { error: 'Alcanzaste el límite de reportes por hora. Inténtalo más tarde.' }
    return { ticket: emitirTicket(`reportes/${crypto.randomUUID()}.${ext}`) }
  } catch (e) {
    console.error('Error al preparar la subida:', e)
    return { error: 'No se pudo procesar la solicitud. Inténtalo de nuevo.' }
  }
}

// PASO 2: la foto ya está en disco (validada al subirla). Se guarda el reporte.
export async function crearReporte(_prev: FormState, formData: FormData): Promise<FormState> {
  if (String(formData.get('sitio_web') ?? '').trim() !== '') return { ok: true }

  const parsed = leerPunto(formData)
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  const ruta = leerTicket(String(formData.get('ticket') ?? ''))
  if (!ruta || !RE_FOTO.test(ruta) || !ruta.startsWith('reportes/'))
    return { error: 'La sesión de subida expiró. Envía el reporte de nuevo.' }

  const url = `/api/uploads/${ruta}`
  const archivo = rutaDesdeUrl(url)!
  try {
    await fs.access(archivo)
  } catch {
    return { error: 'No encontramos la foto subida. Inténtalo de nuevo.' }
  }

  const { categoria, latitud, longitud } = parsed.data
  try {
    // Siempre entra como "pendiente": solo un admin puede verificarlo.
    await query(
      `INSERT INTO public.puntos (categoria, latitud, longitud, imagen_url, estado)
       VALUES ($1, $2, $3, $4, 'pendiente')`,
      [categoria, latitud, longitud, url]
    )
  } catch (e) {
    // Índice único: el ticket ya se usó. No se borra la foto del reporte que sí existe.
    if ((e as { code?: string }).code === '23505') return { error: 'Esa foto ya se usó en otro reporte.' }
    console.error('Error al guardar el reporte:', e)
    await fs.unlink(archivo).catch(() => {})
    return { error: 'No se pudo guardar el reporte. Inténtalo de nuevo.' }
  }

  return { ok: true }
}
