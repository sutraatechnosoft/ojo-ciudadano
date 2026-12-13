'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { query } from '@/lib/db'
import { requireAdmin } from '@/lib/auth'
import { idSchema, leerPunto } from '@/lib/schemas'
import { archivoDeForm, borrarImagenPorUrl, subirImagen } from '@/lib/almacenamiento'
import type { FormState } from '@/lib/types'

function refrescar() {
  revalidatePath('/')
  revalidatePath('/admin/dashboard')
}

// ---------- crear / editar ----------
export async function createPunto(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin()
  const parsed = leerPunto(formData)
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  let imagen_url: string | null = null
  const file = archivoDeForm(formData, 'foto')
  if (file) {
    const res = await subirImagen(file, 'puntos')
    if (res.error) return { error: res.error }
    imagen_url = res.url ?? null
  }

  // Todo punto nace "pendiente": debe verificarse en sitio antes de publicarse.
  const { categoria, latitud, longitud } = parsed.data
  try {
    await query(
      `INSERT INTO public.puntos (categoria, latitud, longitud, imagen_url, estado)
       VALUES ($1, $2, $3, $4, 'pendiente')`,
      [categoria, latitud, longitud, imagen_url]
    )
  } catch (e) {
    console.error('Error al guardar el punto:', e)
    await borrarImagenPorUrl(imagen_url)
    return { error: 'No se pudo guardar el punto.' }
  }

  refrescar()
  redirect('/admin/dashboard')
}

export async function updatePunto(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin()
  if (!idSchema.safeParse(id).success) return { error: 'Identificador inválido.' }
  const parsed = leerPunto(formData)
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  const [actual] = await query<{ imagen_url: string | null }>('SELECT imagen_url FROM public.puntos WHERE id = $1', [id])
  if (!actual) return { error: 'El punto ya no existe.' }

  let nueva: string | null = null
  const file = archivoDeForm(formData, 'foto')
  if (file) {
    const res = await subirImagen(file, 'puntos')
    if (res.error) return { error: res.error }
    nueva = res.url ?? null
  }

  const { categoria, latitud, longitud } = parsed.data
  try {
    await query(
      `UPDATE public.puntos SET categoria = $2, latitud = $3, longitud = $4, imagen_url = COALESCE($5, imagen_url)
       WHERE id = $1`,
      [id, categoria, latitud, longitud, nueva]
    )
  } catch (e) {
    console.error('Error al actualizar el punto:', e)
    await borrarImagenPorUrl(nueva)
    return { error: 'No se pudo actualizar el punto.' }
  }
  if (nueva) await borrarImagenPorUrl(actual.imagen_url)

  refrescar()
  redirect('/admin/dashboard')
}

// ---------- verificación en sitio ----------
const verificarSchema = z.object({
  confirmo: z.literal('on', {
    errorMap: () => ({ message: 'Debes confirmar que visitaste el sitio y comprobaste que existe.' }),
  }),
  nota: z.string().trim().max(500, 'La nota admite máximo 500 caracteres.'),
})

export async function verificarPunto(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin()
  if (!idSchema.safeParse(id).success) return { error: 'Identificador inválido.' }

  const parsed = verificarSchema.safeParse({
    confirmo: formData.get('confirmo'),
    nota: formData.get('nota') ?? '',
  })
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  let foto: string | null = null
  const file = archivoDeForm(formData, 'foto_verificacion')
  if (file) {
    const res = await subirImagen(file, 'verificaciones')
    if (res.error) return { error: res.error }
    foto = res.url ?? null
  }

  const filas = await query(
    `UPDATE public.puntos SET estado = 'verificado', verificado_por = $2, verificado_en = NOW(),
       nota_verificacion = $3, foto_verificacion_url = COALESCE($4, foto_verificacion_url)
     WHERE id = $1 RETURNING id`,
    [id, admin.id, parsed.data.nota || null, foto]
  )
  if (filas.length === 0) {
    await borrarImagenPorUrl(foto)
    return { error: 'No se pudo verificar el punto.' }
  }

  refrescar()
  redirect('/admin/dashboard')
}

const rechazarSchema = z.object({
  motivo: z.string().trim().min(3, 'Indica el motivo del rechazo.').max(500, 'El motivo admite máximo 500 caracteres.'),
})

export async function rechazarPunto(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin()
  if (!idSchema.safeParse(id).success) return { error: 'Identificador inválido.' }

  const parsed = rechazarSchema.safeParse({ motivo: formData.get('motivo') ?? '' })
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  const filas = await query(
    `UPDATE public.puntos SET estado = 'rechazado', verificado_por = $2, verificado_en = NOW(),
       nota_verificacion = $3 WHERE id = $1 RETURNING id`,
    [id, admin.id, parsed.data.motivo]
  )
  if (filas.length === 0) return { error: 'No se pudo rechazar el punto.' }

  refrescar()
  redirect('/admin/dashboard?estado=rechazado')
}

// Devuelve un punto a "pendiente" (deja de mostrarse en el mapa).
export async function reabrirPunto(formData: FormData) {
  await requireAdmin()
  const id = idSchema.safeParse(formData.get('id'))
  if (!id.success) return

  const [actual] = await query<{ foto_verificacion_url: string | null }>(
    'SELECT foto_verificacion_url FROM public.puntos WHERE id = $1',
    [id.data]
  )
  await query(
    `UPDATE public.puntos SET estado = 'pendiente', verificado_por = NULL, verificado_en = NULL,
       nota_verificacion = NULL, foto_verificacion_url = NULL WHERE id = $1`,
    [id.data]
  )
  await borrarImagenPorUrl(actual?.foto_verificacion_url ?? null)

  refrescar()
  redirect('/admin/dashboard')
}

// ---------- eliminar ----------
export async function deletePunto(formData: FormData) {
  await requireAdmin()
  const id = idSchema.safeParse(formData.get('id'))
  if (!id.success) return

  const [borrado] = await query<{ imagen_url: string | null; foto_verificacion_url: string | null }>(
    'DELETE FROM public.puntos WHERE id = $1 RETURNING imagen_url, foto_verificacion_url',
    [id.data]
  )
  await borrarImagenPorUrl(borrado?.imagen_url ?? null)
  await borrarImagenPorUrl(borrado?.foto_verificacion_url ?? null)

  refrescar()
}
