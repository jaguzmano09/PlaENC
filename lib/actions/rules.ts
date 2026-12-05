'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export async function createCategory(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const name = String(formData.get('name') ?? '').trim()
  const redirectTo = String(formData.get('redirect_to') ?? '/presupuestos/categorias')
  const transactionReturn = redirectTo.match(/^\/transacciones\/nueva(?:\?purchase_draft_id=([0-9a-f-]{36}))?$/i)
  const safeRedirectTo = transactionReturn
    ? `/transacciones/nueva${transactionReturn[1] ? `?purchase_draft_id=${encodeURIComponent(transactionReturn[1])}` : ''}`
    : '/presupuestos/categorias'
  const errorParameter = safeRedirectTo.startsWith('/transacciones/nueva') ? 'category_error' : 'error'
  const fail = (message: string): never => {
    redirect(safeRedirectTo + (safeRedirectTo.includes('?') ? '&' : '?') + `${errorParameter}=` + encodeURIComponent(message))
  }
  if (!name || name.length > 80) {
    fail('Escribe un nombre de categoría de hasta 80 caracteres.')
  }

  const { data: categories, error: categoriesError } = await supabase
    .from('categories')
    .select('name')
    .eq('user_id', user.id)
  if (categoriesError) {
    fail('No pudimos verificar tus categorías. Inténtalo de nuevo.')
  }
  if ((categories ?? []).some((category) => category.name.trim().toLocaleLowerCase('es-CO') === name.toLocaleLowerCase('es-CO'))) {
    fail('Ya existe una categoría con ese nombre.')
  }

  const { error } = await supabase.from('categories').insert({
    user_id: user.id,
    name,
    is_active: true,
  })
  if (error) {
    fail('No pudimos crear la categoría. Inténtalo de nuevo.')
  }

  revalidatePath('/presupuestos/categorias')
  revalidatePath('/transacciones/nueva')
  revalidatePath('/revision')
  revalidatePath('/cuentas')
  revalidatePath('/')
  redirect(safeRedirectTo + (safeRedirectTo.includes('?') ? '&' : '?') + 'success=' + encodeURIComponent(`Categoría «${name}» creada.`))
}

export async function createRule(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const pattern = (formData.get('pattern') as string)?.trim().toLowerCase()
  const match_type = formData.get('match_type') as 'contains' | 'exact' | 'regex'
  const category_id = formData.get('category_id') as string
  const priorityRaw = formData.get('priority') as string
  const priority = priorityRaw ? Number(priorityRaw) : 0

  if (!pattern || !category_id) throw new Error('Patrón y categoría son obligatorios')

  if (!['contains', 'exact', 'regex'].includes(match_type)) throw new Error('Invalid match type')

  const { error } = await supabase.from('categorization_rules').insert({
    user_id: user.id,
    pattern,
    match_type,
    category_id,
    priority,
    source: 'manual',
  })
  if (error) throw error

  revalidatePath('/reglas')
}

export async function toggleRuleActive(formData: FormData) {
  const supabase = await createClient()
  const id = formData.get('id') as string
  const is_active = formData.get('is_active') === 'true'
  const { error } = await supabase.from('categorization_rules').update({ is_active }).eq('id', id)
  if (error) throw error
  revalidatePath('/reglas')
}

export async function deleteRule(formData: FormData) {
  const supabase = await createClient()
  const id = formData.get('id') as string
  const { error } = await supabase.from('categorization_rules').delete().eq('id', id)
  if (error) throw error
  revalidatePath('/reglas')
}
