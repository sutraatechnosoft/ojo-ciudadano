import 'server-only'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { query } from './db'
import { SESSION_COOKIE, sessionCookieOptions, signAdminSession, verifyAdminSession, type AdminSession } from './session'

export type Admin = {
  id: string
  email: string
  totp_secret: string | null
  totp_activado: boolean
}

export async function abrirSesion(sesion: AdminSession) {
  ;(await cookies()).set(SESSION_COOKIE, await signAdminSession(sesion), sessionCookieOptions())
}

export async function cerrarSesion() {
  ;(await cookies()).delete(SESSION_COOKIE)
}

// Además de la firma, comprueba que el usuario siga existiendo (borrarlo corta su acceso).
export async function leerSesion() {
  const sesion = await verifyAdminSession((await cookies()).get(SESSION_COOKIE)?.value)
  if (!sesion) return null
  const [admin] = await query<Admin>(
    'SELECT id, email, totp_secret, totp_activado FROM public.admins WHERE id = $1',
    [sesion.sub]
  )
  return admin ? { admin, aal: sesion.aal } : null
}

// Control de acceso de páginas y Server Actions del panel: exige contraseña + 2FA.
export async function requireAdmin(): Promise<Admin> {
  const s = await leerSesion()
  if (!s) redirect('/admin/login')
  if (s.aal !== 'aal2') redirect('/admin/2fa')
  return s.admin
}
