import { notFound } from 'next/navigation'
import { z } from 'zod'
import { query } from '@/lib/db'
import { requireAdmin } from '@/lib/auth'
import PuntoForm from '@/components/PuntoForm'
import { updatePunto } from '../../actions'
import type { Punto } from '@/lib/types'

export const dynamic = 'force-dynamic'

export default async function EditarPuntoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) notFound()

  await requireAdmin()
  const [data] = await query<Punto>('SELECT * FROM public.puntos WHERE id = $1', [id])
  if (!data) notFound()

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-2xl rounded-lg bg-white p-6 shadow">
        <h1 className="mb-6 text-xl font-semibold text-slate-900">Editar punto</h1>
        <PuntoForm action={updatePunto.bind(null, id)} punto={data} submitLabel="Guardar cambios" />
      </div>
    </main>
  )
}
