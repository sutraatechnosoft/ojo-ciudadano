import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, verifyAdminSession } from '@/lib/session'

// OWASP A01: toda ruta /admin/* (excepto login) exige sesión. Es el primer filtro;
// cada página y Server Action vuelve a comprobarlo contra la base (requireAdmin).
export async function middleware(request: NextRequest) {
  const sesion = await verifyAdminSession(request.cookies.get(SESSION_COOKIE)?.value)
  const { pathname } = request.nextUrl

  const redirectTo = (path: string) => {
    const url = request.nextUrl.clone()
    url.pathname = path
    url.search = ''
    return NextResponse.redirect(url)
  }

  // El login siempre se muestra: si el usuario fue borrado, así no queda en un bucle de redirecciones.
  if (pathname === '/admin/login') return NextResponse.next()
  if (!sesion) return redirectTo('/admin/login')
  if (sesion.aal !== 'aal2' && pathname !== '/admin/2fa') return redirectTo('/admin/2fa')
  return NextResponse.next()
}

export const config = {
  matcher: ['/admin/:path*'],
}
