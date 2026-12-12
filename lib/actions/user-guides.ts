'use server'

import { createClient } from '@/lib/supabase/server'

const allowedRoutes = new Set(['/', '/onboarding', '/cuentas', '/transacciones', '/transacciones/nueva', '/presupuestos/categorias', '/pagos-recurrentes', '/mercado', '/revision', '/reglas', '/correo', '/transacciones/ocr', '/inversiones', '/configuracion'])

export async function saveUserGuide(route: string, step: number, dismissed: boolean) {
  if (!allowedRoutes.has(route) || !Number.isInteger(step) || step < 0 || step > 20) return false
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return false
  const { error } = await db.from('user_guides').upsert({ user_id: user.id, route, step, seen: true, dismissed, updated_at: new Date().toISOString() })
  return !error
}
