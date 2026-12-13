'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { verifySync } from 'otplib'
import { query } from '@/lib/db'
import { abrirSesion, leerSesion } from '@/lib/auth'
import { permitirIntento } from '@/lib/limite'
import type { FormState } from '@/lib/types'

const codigoSchema = z.string().regex(/^\d{6}$/, 'Ingresa los 6 dígitos del código.')

// Sirve para el primer enrolamiento (activa el secreto) y para los inicios de sesión posteriores.
export async function verificarCodigo(_prev: FormState, formData: FormData): Promise<FormState> {
  const code = codigoSchema.safeParse(String(formData.get('codigo') ?? '').replace(/\s/g, ''))
  if (!code.success) return { error: code.error.issues[0].message }

  const sesion = await leerSesion()
  if (!sesion?.admin.totp_secret) redirect('/admin/login')
  const { admin } = sesion

  if (!(await permitirIntento(`2fa:${admin.id}`, 10))) return { error: 'Demasiados intentos. Espera una hora.' }

  const incorrecto = { error: 'Código incorrecto o vencido. Inténtalo de nuevo.' }
  const res = verifySync({ secret: admin.totp_secret!, token: code.data, epochTolerance: 30 })
  if (!res.valid || !('timeStep' in res)) return incorrecto

  // Solo avanza si el paso es nuevo: un código no se puede usar dos veces.
  const filas = await query(
    `UPDATE public.admins SET totp_activado = true, totp_ultimo_paso = $2
     WHERE id = $1 AND (totp_ultimo_paso IS NULL OR totp_ultimo_paso < $2) RETURNING id`,
    [admin.id, res.timeStep]
  )
  if (filas.length === 0) return incorrecto

  await abrirSesion({ sub: admin.id, email: admin.email, aal: 'aal2' })
  redirect('/admin/dashboard')
}
