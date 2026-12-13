'use server'

import { query } from '@/lib/db'
import { permitirIntento } from '@/lib/limite'
import { contactoSchema } from '@/lib/schemas'
import { verificarCaptcha } from '@/lib/captcha'
import type { FormState } from '@/lib/types'

const MAX_MENSAJES_POR_HORA = 5

export async function enviarContacto(_prev: FormState, formData: FormData): Promise<FormState> {
  // Honeypot: si un bot lo llena, fingimos éxito sin guardar nada.
  if (String(formData.get('sitio_web') ?? '').trim() !== '') return { ok: true }

  const parsed = contactoSchema.safeParse({
    nombre: formData.get('nombre'),
    email: formData.get('email'),
    mensaje: formData.get('mensaje'),
  })
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  const errCaptcha = await verificarCaptcha(formData)
  if (errCaptcha) return { error: errCaptcha }

  try {
    if (!(await permitirIntento('contacto', MAX_MENSAJES_POR_HORA)))
      return { error: 'Alcanzaste el límite de mensajes por hora. Inténtalo más tarde.' }

    const { nombre, email, mensaje } = parsed.data
    await query('INSERT INTO public.contactos (nombre, email, mensaje) VALUES ($1, $2, $3)', [nombre, email, mensaje])
  } catch (e) {
    console.error('Error al guardar el contacto:', e)
    return { error: 'No se pudo enviar el mensaje. Inténtalo de nuevo.' }
  }

  return { ok: true }
}
