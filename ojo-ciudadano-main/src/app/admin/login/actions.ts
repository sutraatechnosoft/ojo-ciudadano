'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import { query } from '@/lib/db'
import { abrirSesion, cerrarSesion } from '@/lib/auth'
import { permitirIntento } from '@/lib/limite'
import { verificarCaptcha } from '@/lib/captcha'

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(200),
})

export type LoginState = { error?: string }

// Hash de relleno: el login tarda lo mismo exista o no el correo.
const HASH_FALSO = bcrypt.hashSync('contraseña-inexistente', 12)

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  })
  // Mensaje genérico: no revela si el usuario existe (OWASP A07).
  const generic = 'Credenciales inválidas o acceso no autorizado.'
  if (!parsed.success) return { error: generic }

  const errCaptcha = await verificarCaptcha(formData)
  if (errCaptcha) return { error: errCaptcha }

  if (!(await permitirIntento('login', 10))) return { error: 'Demasiados intentos. Espera una hora.' }

  const [admin] = await query<{ id: string; email: string; password_hash: string }>(
    'SELECT id, email, password_hash FROM public.admins WHERE email = $1',
    [parsed.data.email]
  )
  const ok = await bcrypt.compare(parsed.data.password, admin?.password_hash ?? HASH_FALSO)
  if (!admin || !ok) return { error: generic }

  // La sesión queda en nivel aal1: /admin/2fa pide el código (o configura el 2FA la primera vez).
  await abrirSesion({ sub: admin.id, email: admin.email, aal: 'aal1' })
  redirect('/admin/2fa')
}

export async function logout() {
  await cerrarSesion()
  redirect('/admin/login')
}
