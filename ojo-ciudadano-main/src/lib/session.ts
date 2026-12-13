import { SignJWT } from 'jose/jwt/sign'
import { jwtVerify } from 'jose/jwt/verify'

export const SESSION_COOKIE = 'ojo_admin_session'

export type AdminSession = {
  sub: string
  email: string
  aal: 'aal1' | 'aal2'
}

function getSecretKey() {
  const secret = process.env.ADMIN_JWT_SECRET
  if (!secret || secret.length < 32) {
    throw new Error('ADMIN_JWT_SECRET debe tener al menos 32 caracteres')
  }
  return new TextEncoder().encode(secret)
}

export async function signAdminSession(payload: AdminSession): Promise<string> {
  return new SignJWT({ email: payload.email, aal: payload.aal })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime('8h')
    .sign(getSecretKey())
}

export async function verifyAdminSession(token: string | undefined): Promise<AdminSession | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, getSecretKey())
    if (
      typeof payload.sub === 'string' &&
      typeof payload.email === 'string' &&
      (payload.aal === 'aal1' || payload.aal === 'aal2')
    ) {
      return {
        sub: payload.sub,
        email: payload.email,
        aal: payload.aal,
      }
    }
    return null
  } catch {
    return null
  }
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 60 * 60 * 8,
  }
}