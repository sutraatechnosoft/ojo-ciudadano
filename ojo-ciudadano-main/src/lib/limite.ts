import 'server-only'
import { transaccion } from './db'
import { hashIp } from './captcha'

// Límite por IP y por hora. Devuelve false si ya se alcanzó; si no, registra el intento.
// El candado por hash evita que varias peticiones simultáneas se salten el límite.
export async function permitirIntento(ambito: string, max: number): Promise<boolean> {
  const hash = await hashIp(ambito)
  return transaccion(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [hash])
    const { rows } = await c.query<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM public.reportes_limite
       WHERE ip_hash = $1 AND created_at >= NOW() - INTERVAL '1 hour'`,
      [hash]
    )
    if (rows[0].total >= max) return false
    await c.query('INSERT INTO public.reportes_limite (ip_hash) VALUES ($1)', [hash])
    return true
  })
}
