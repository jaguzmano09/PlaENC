'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

const SHOPPING_PATH = '/mercado'

function normalizeName(value: string) {
  return value
    .trim()
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
}

function requiredText(formData: FormData, name: string) {
  return String(formData.get(name) ?? '').trim()
}

async function getUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  return { supabase, user }
}

async function isListActive(supabase: Awaited<ReturnType<typeof createClient>>, listId: string) {
  const { data } = await supabase.from('shopping_lists').select('status').eq('id', listId).maybeSingle()
  return data?.status === 'activa'
}

async function isItemInActiveList(supabase: Awaited<ReturnType<typeof createClient>>, itemId: string) {
  const { data: item } = await supabase.from('shopping_list_items').select('list_id').eq('id', itemId).maybeSingle()
  return item ? isListActive(supabase, item.list_id) : false
}

export async function createStore(formData: FormData) {
  const { supabase, user } = await getUser()
  const name = requiredText(formData, 'name')
  if (!name) redirect(`${SHOPPING_PATH}?error=Escribe el nombre de la tienda`)

  const { error } = await supabase.from('stores').insert({ user_id: user.id, name, name_key: normalizeName(name) })
  if (error) {
    const message = error.code === '23505' ? 'Esa tienda ya existe' : 'No pudimos completar la operación. Inténtalo de nuevo.'
    redirect(`${SHOPPING_PATH}?error=${encodeURIComponent(message)}`)
  }
  revalidatePath(SHOPPING_PATH)
  redirect(SHOPPING_PATH)
}

export async function updateStore(formData: FormData) {
  const { supabase } = await getUser()
  const id = requiredText(formData, 'id')
  const name = requiredText(formData, 'name')
  if (!id || !name) redirect(`${SHOPPING_PATH}?error=Escribe el nombre de la tienda`)

  const { error } = await supabase
    .from('stores')
    .update({ name, name_key: normalizeName(name) })
    .eq('id', id)
  if (error) {
    const message = error.code === '23505' ? 'Esa tienda ya existe' : 'No pudimos completar la operación. Inténtalo de nuevo.'
    redirect(`${SHOPPING_PATH}?error=${encodeURIComponent(message)}`)
  }
  revalidatePath(SHOPPING_PATH)
  redirect(SHOPPING_PATH)
}

export async function deleteStore(formData: FormData) {
  const { supabase } = await getUser()
  const id = requiredText(formData, 'id')
  const { error } = await supabase.from('stores').delete().eq('id', id)
  if (error) redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('No pudimos completar la operación. Inténtalo de nuevo.')}`)
  revalidatePath(SHOPPING_PATH)
  redirect(SHOPPING_PATH)
}

export async function createShoppingList(formData: FormData) {
  const { supabase, user } = await getUser()
  const name = requiredText(formData, 'name')
  const storeId = requiredText(formData, 'store_id') || null
  if (!name) redirect(`${SHOPPING_PATH}?error=Escribe el nombre de la lista`)

  const { error } = await supabase.from('shopping_lists').insert({
    user_id: user.id,
    name,
    store_id: storeId,
    status: 'activa',
  })
  if (error) redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('No pudimos completar la operación. Inténtalo de nuevo.')}`)
  revalidatePath(SHOPPING_PATH)
  redirect(SHOPPING_PATH)
}

export async function updateShoppingList(formData: FormData) {
  const { supabase } = await getUser()
  const id = requiredText(formData, 'id')
  const name = requiredText(formData, 'name')
  const storeId = requiredText(formData, 'store_id') || null
  if (!id || !name) redirect(`${SHOPPING_PATH}?error=Escribe el nombre de la lista`)
  if (!await isListActive(supabase, id)) redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('Reabre la lista antes de editarla')}`)

  const { error } = await supabase
    .from('shopping_lists')
    .update({ name, store_id: storeId })
    .eq('id', id)
  if (error) redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('No pudimos completar la operación. Inténtalo de nuevo.')}`)
  revalidatePath(SHOPPING_PATH)
  redirect(SHOPPING_PATH)
}

export async function deleteShoppingList(formData: FormData) {
  const { supabase } = await getUser()
  const id = requiredText(formData, 'id')
  if (!id || !await isListActive(supabase, id)) redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('Reabre la lista antes de eliminarla')}`)
  const { error } = await supabase.from('shopping_lists').delete().eq('id', id)
  if (error) redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('No pudimos completar la operación. Inténtalo de nuevo.')}`)
  revalidatePath(SHOPPING_PATH)
  redirect(SHOPPING_PATH)
}

export async function addShoppingListItem(formData: FormData) {
  const { supabase, user } = await getUser()
  const listId = requiredText(formData, 'list_id')
  const name = requiredText(formData, 'name')
  const quantityValue = requiredText(formData, 'quantity')
  const quantity = quantityValue ? Number(quantityValue) : 1
  const unit = requiredText(formData, 'unit') || 'und'
  const estimated = requiredText(formData, 'estimated_unit_price')
  if (!listId || !name || !Number.isFinite(quantity) || quantity <= 0) {
    redirect(`${SHOPPING_PATH}?error=Completa el artículo y una cantidad válida`)
  }
  if (!await isListActive(supabase, listId)) redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('Reabre la lista antes de agregar artículos')}`)

  const { data: lastItem } = await supabase
    .from('shopping_list_items')
    .select('position')
    .eq('list_id', listId)
    .order('position', { ascending: false })
    .limit(1)
    .maybeSingle()

  const nameKey = normalizeName(name)
  const { data: list } = await supabase.from('shopping_lists').select('store_id').eq('id', listId).single()
  let latestPriceQuery = supabase
    .from('price_history')
    .select('unit_price')
    .eq('user_id', user.id)
    .eq('name_key', nameKey)
    .eq('unit', unit)
    .order('observed_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(1)
  latestPriceQuery = list?.store_id ? latestPriceQuery.eq('store_id', list.store_id) : latestPriceQuery.is('store_id', null)
  const { data: latestPrice } = await latestPriceQuery.maybeSingle()

  const { error } = await supabase.from('shopping_list_items').insert({
    user_id: user.id,
    list_id: listId,
    name,
    name_key: nameKey,
    quantity,
    unit,
    // Only the user's latest exact product + unit + store price is suggested. It remains editable.
    estimated_unit_price: estimated !== '' ? Number(estimated) : latestPrice?.unit_price ?? null,
    position: (lastItem?.position ?? -1) + 1,
  })
  if (error) redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('No pudimos completar la operación. Inténtalo de nuevo.')}`)
  revalidatePath(SHOPPING_PATH)
  redirect(`${SHOPPING_PATH}?success=${encodeURIComponent(`"${name}" se agregó a la lista`)}&success_list_id=${encodeURIComponent(listId)}`)
}

export async function updateShoppingListItem(formData: FormData) {
  const { supabase } = await getUser()
  const id = requiredText(formData, 'id')
  const name = requiredText(formData, 'name')
  const quantity = Number(formData.get('quantity'))
  const unit = requiredText(formData, 'unit')
  const estimated = requiredText(formData, 'estimated_unit_price')
  const actual = requiredText(formData, 'actual_unit_price')
  const isChecked = formData.get('is_checked') === 'true'
  if (!id || !name || !Number.isFinite(quantity) || quantity <= 0) {
    redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('Datos inválidos para el artículo')}`)
  }
  if (!await isItemInActiveList(supabase, id)) redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('Reabre la lista antes de editar artículos')}`)

  const { error } = await supabase.from('shopping_list_items').update({
    name,
    name_key: normalizeName(name),
    quantity,
    unit,
    estimated_unit_price: estimated ? Number(estimated) : null,
    actual_unit_price: actual ? Number(actual) : null,
    is_checked: isChecked,
    group_name: requiredText(formData, 'group_name') || null,
  }).eq('id', id)
  if (error) redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('No pudimos completar la operación. Inténtalo de nuevo.')}`)
  revalidatePath(SHOPPING_PATH)
  redirect(SHOPPING_PATH)
}

export async function saveShoppingItemPrice(formData: FormData) {
  const { supabase } = await getUser()
  const id = requiredText(formData, 'id')
  const rawPrice = requiredText(formData, 'actual_unit_price')
  const price = rawPrice === '' ? null : Number(rawPrice)
  if (!id || (price !== null && (!Number.isFinite(price) || price < 0))) {
    redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('Ingresa un precio real válido.')}`)
  }
  if (!await isItemInActiveList(supabase, id)) {
    redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('Reabre la lista antes de editar precios.')}`)
  }
  const { error } = await supabase.from('shopping_list_items').update({ actual_unit_price: price }).eq('id', id)
  if (error) redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('No pudimos guardar el precio real. Inténtalo de nuevo.')}`)
  revalidatePath(SHOPPING_PATH)
  redirect(SHOPPING_PATH)
}

export async function toggleShoppingListItem(formData: FormData) {
  const { supabase } = await getUser()
  const id = requiredText(formData, 'id')
  const isChecked = formData.get('is_checked') === 'true'
  if (!id) return { error: 'No se encontró el artículo' }
  if (!await isItemInActiveList(supabase, id)) return { error: 'Reabre la lista antes de cambiar sus artículos' }

  const { error } = await supabase
    .from('shopping_list_items')
    .update({ is_checked: isChecked })
    .eq('id', id)

  if (error) return { error: 'No pudimos completar la operación. Inténtalo de nuevo.' }
  revalidatePath(SHOPPING_PATH)
  return { error: null }
}

export async function deleteShoppingListItem(formData: FormData) {
  const { supabase } = await getUser()
  const id = requiredText(formData, 'id')
  if (!id || !await isItemInActiveList(supabase, id)) redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('Reabre la lista antes de eliminar artículos')}`)
  const { error } = await supabase.from('shopping_list_items').delete().eq('id', id)
  if (error) redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('No pudimos completar la operación. Inténtalo de nuevo.')}`)
  revalidatePath(SHOPPING_PATH)
  redirect(SHOPPING_PATH)
}

export async function duplicateShoppingList(formData: FormData) {
  const { supabase, user } = await getUser()
  const listId = requiredText(formData, 'id')
  const { data: source, error: sourceError } = await supabase
    .from('shopping_lists')
    .select('name, store_id')
    .eq('id', listId)
    .single()
  if (sourceError || !source) redirect(`${SHOPPING_PATH}?error=No se encontró la lista`)

  const { data: newList, error } = await supabase
    .from('shopping_lists')
    .insert({ user_id: user.id, name: `${source.name} (copia)`, store_id: source.store_id, status: 'activa' })
    .select('id')
    .single()
  if (error || !newList) redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('No se pudo duplicar la lista.')}`)

  const { data: items } = await supabase
    .from('shopping_list_items')
    .select('name, name_key, quantity, unit, actual_unit_price, position, notes')
    .eq('list_id', listId)
    .order('position')

  let historyQuery = supabase
    .from('price_history')
    .select('name_key, unit, unit_price, observed_on')
    .eq('user_id', user.id)
    .order('observed_on', { ascending: false })
  historyQuery = source.store_id
    ? historyQuery.eq('store_id', source.store_id)
    : historyQuery.is('store_id', null)
  const { data: history } = await historyQuery

  if (items?.length) {
    const { error: itemsError } = await supabase.from('shopping_list_items').insert(
      items.map((item) => {
        const lastPrice = history?.find((entry) => entry.name_key === item.name_key && entry.unit === item.unit)
        return {
        user_id: user.id,
        list_id: newList.id,
        name: item.name,
        name_key: item.name_key,
        quantity: item.quantity,
        unit: item.unit,
        estimated_unit_price: lastPrice?.unit_price ?? item.actual_unit_price,
        position: item.position,
        notes: item.notes,
        }
      }),
    )
    if (itemsError) redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('No pudimos completar la operación. Inténtalo de nuevo.')}`)
  }
  revalidatePath(SHOPPING_PATH)
  redirect(SHOPPING_PATH)
}

export async function completeShoppingList(formData: FormData) {
  const { supabase } = await getUser()
  const id = requiredText(formData, 'id')
  const observedOn = requiredText(formData, 'observed_on') || undefined
  const { error } = await supabase.rpc('complete_shopping_list', { p_list_id: id, p_observed_on: observedOn })
  if (error) redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('No pudimos completar la operación. Inténtalo de nuevo.')}`)
  revalidatePath(SHOPPING_PATH)
  redirect(SHOPPING_PATH)
}

export async function reopenShoppingList(formData: FormData) {
  const { supabase } = await getUser()
  const id = requiredText(formData, 'id')
  const { error } = await supabase.rpc('reopen_shopping_list', { p_list_id: id })
  if (error) redirect(`${SHOPPING_PATH}?error=${encodeURIComponent('No pudimos completar la operación. Inténtalo de nuevo.')}`)
  revalidatePath(SHOPPING_PATH)
  redirect(SHOPPING_PATH)
}

export async function createShoppingPurchaseDraft(formData: FormData) {
  const { supabase } = await getUser()
  const requestedListIds = formData.getAll('list_id').map(String).filter(Boolean)
  if (!requestedListIds.length) redirect(`${SHOPPING_PATH}?error=Selecciona al menos una lista`)

  const { data: draftId, error } = await supabase.rpc('create_shopping_purchase_draft', {
    p_list_ids: Array.from(new Set(requestedListIds)),
  })
  if (error || !draftId) {
    const message = error?.message.includes('Todos los artículos marcados necesitan precio real')
      ? 'Falta el precio real de algún artículo marcado. Guárdalo y vuelve a preparar la compra.'
      : error?.message.includes('Marca al menos un artículo')
        ? 'Marca al menos un artículo antes de preparar la compra.'
        : 'No pudimos preparar la compra. Revisa que las listas sigan activas y que todos los artículos marcados tengan precio real.'
    redirect(`${SHOPPING_PATH}?error=${encodeURIComponent(message)}`)
  }
  redirect(`/transacciones/nueva?purchase_draft_id=${draftId}`)
}
