import { redirect } from 'next/navigation'
import { generateSecret, generateURI } from 'otplib'
import QRCode from 'qrcode'
import { query } from '@/lib/db'
import { leerSesion } from '@/lib/auth'
import { logout } from '../login/actions'
import TwoFactorForm from './TwoFactorForm'
import { verificarCodigo } from './actions'

export const dynamic = 'force-dynamic'

export default async function DosFactoresPage() {
  const sesion = await leerSesion()
  if (!sesion) redirect('/admin/login')
  if (sesion.aal === 'aal2') redirect('/admin/dashboard')
  const { admin } = sesion

  let contenido: React.ReactNode

  if (admin.totp_activado) {
    contenido = (
      <>
        <h1 className="mb-1 text-xl font-semibold text-slate-900">Verificación en dos pasos</h1>
        <p className="mb-6 mt-0 text-sm text-slate-600">
          Abre Google Authenticator e ingresa el código de “Ojo Ciudadano”.
        </p>
        <TwoFactorForm action={verificarCodigo} submitLabel="Verificar" />
      </>
    )
  } else {
    // Primer ingreso: el secreto se crea una sola vez y se reutiliza hasta que se activa.
    let secreto = admin.totp_secret
    if (!secreto) {
      const [fila] = await query<{ totp_secret: string }>(
        'UPDATE public.admins SET totp_secret = COALESCE(totp_secret, $2) WHERE id = $1 RETURNING totp_secret',
        [admin.id, generateSecret()]
      )
      secreto = fila.totp_secret
    }
    const qr = await QRCode.toDataURL(generateURI({ issuer: 'Ojo Ciudadano', label: admin.email, secret: secreto }))

    contenido = (
        <>
          <h1 className="mb-1 text-xl font-semibold text-slate-900">Configura tu verificación en dos pasos</h1>
          <p className="mb-4 mt-0 text-sm text-slate-600">
            1. Abre <strong>Google Authenticator</strong> y escanea este código QR.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="Código QR para Google Authenticator" className="mx-auto h-48 w-48" />
          <p className="mb-1 mt-3 text-center text-xs text-slate-500">¿No puedes escanear? Ingresa esta clave:</p>
          <p className="m-0 break-all rounded bg-slate-100 p-2 text-center font-mono text-xs text-slate-800">
            {secreto}
          </p>
          <p className="mb-4 mt-4 text-sm text-slate-600">2. Ingresa el código de 6 dígitos que muestra la app.</p>
          <TwoFactorForm action={verificarCodigo} submitLabel="Activar y entrar" />
        </>
    )
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-sm rounded-lg bg-white p-8 shadow">
        {contenido}
        <form action={logout} className="mt-6 text-center">
          <button type="submit" className="text-sm text-slate-600 hover:underline">
            Cancelar y cerrar sesión
          </button>
        </form>
      </div>
    </main>
  )
}
