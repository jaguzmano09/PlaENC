'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getExpenseLocationStatusesWithYield } from '@/lib/data/expense-location-status'
import { isSameTransferLocation } from '@/lib/finance/transfer'
import { validTransactionFields } from '@/lib/finance/validate-transaction'
import type { Database } from '@/lib/types/database.types'

type TransactionType = Database['public']['Enums']['transaction_type']
type SavingsOperation = 'ingreso' | 'retiro'
type RateSource = 'cop' | 'frankfurter_reference' | 'manual'

function readCopRate(formData: FormData, prefix: 'source' | 'destination', currencyCode: string, occurredAt: string) {
  if (currencyCode === 'COP') return { rate: 1, date: occurredAt, source: 'cop' as RateSource }
  const rate = Number(formData.get(`${prefix}_cop_rate`))
  const date = String(formData.get(`${prefix}_cop_rate_date`) ?? '')
  const source = String(formData.get(`${prefix}_cop_rate_source`) ?? '') as RateSource
  if (!Number.isFinite(rate) || rate <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || !['frankfurter_reference', 'manual'].includes(source)) return null
  return { rate, date, source }
}

export async function refreshExpenseLocationStatuses(periodMonth: string) {
  if (!/^\d{4}-\d{2}-01$/.test(periodMonth)) throw new Error('Mes inválido')
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')
  return getExpenseLocationStatusesWithYield(supabase, periodMonth)
}

export async function createManualTransaction(formData: FormData) {
  const supabase = await createClient()

  const occurred_at = formData.get('occurred_at') as string
  const type = formData.get('type') as TransactionType
  const savings_operation = (formData.get('savings_operation') as SavingsOperation) || null
  const submission_id = (formData.get('submission_id') as string) || null
  const category_id = (formData.get('category_id') as string) || null
  const account_id = formData.get('account_id') as string
  const wallet_id = (formData.get('wallet_id') as string) || null
  const destination_account_id = (formData.get('destination_account_id') as string) || null
  const destination_wallet_id = (formData.get('destination_wallet_id') as string) || null
  const destination_category_id = (formData.get('destination_category_id') as string) || null
  const description = (formData.get('description') as string) || null
  const amount = Number(formData.get('amount'))
  const destinationAmountRaw = formData.get('destination_amount')
  const destination_amount = destinationAmountRaw ? Number(destinationAmountRaw) : null
  const isNecessaryRaw = formData.get('is_necessary') as string | null
  const is_necessary = !isNecessaryRaw ? null : isNecessaryRaw === 'true'
  const purchaseDraftId = (formData.get('purchase_draft_id') as string) || null

  if (!validTransactionFields(occurred_at, type, amount, description) || !account_id || type === 'Ahorro'
    || ((type === 'Gasto' || type === 'Ingreso' || type === 'Transferencia') && !category_id)
    || (type === 'Transferencia' && (!destination_account_id || !destination_category_id))) {
    redirect('/transacciones/nueva?error=' + encodeURIComponent('Completa fecha, tipo, cuenta y un monto válido.'))
  }

  if (type === 'Transferencia' && isSameTransferLocation(account_id, wallet_id, destination_account_id!, destination_wallet_id)) {
    redirect('/transacciones/nueva?error=' + encodeURIComponent('El origen y el destino deben ser ubicaciones diferentes.'))
  }

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: sourceAccount } = await supabase.from('accounts').select('currency_code').eq('id', account_id).eq('user_id', user.id).maybeSingle()
  const { data: destinationAccount } = destination_account_id
    ? await supabase.from('accounts').select('currency_code').eq('id', destination_account_id).eq('user_id', user.id).maybeSingle()
    : { data: null }
  const isConversion = type === 'Transferencia' && sourceAccount?.currency_code !== destinationAccount?.currency_code
  if (!sourceAccount || (type === 'Transferencia' && !destinationAccount)
    || (isConversion && (destination_amount === null || !Number.isFinite(destination_amount) || destination_amount <= 0))
    || (!isConversion && destination_amount !== null)) {
    redirect('/transacciones/nueva?error=' + encodeURIComponent('Revisa las cuentas, sus monedas y el monto recibido.'))
  }
  const sourceCopRate = sourceAccount ? readCopRate(formData, 'source', sourceAccount.currency_code, occurred_at) : null
  const destinationCopRate = type === 'Transferencia' && destinationAccount
    ? readCopRate(formData, 'destination', destinationAccount.currency_code, occurred_at)
      ?? (destinationAccount.currency_code === sourceAccount?.currency_code ? sourceCopRate : null)
    : null
  if (!sourceCopRate || (type === 'Transferencia' && !destinationCopRate)) {
    redirect('/transacciones/nueva?error=' + encodeURIComponent('Ingresa una tasa de referencia COP válida para cada moneda extranjera involucrada.'))
  }
  if (purchaseDraftId && sourceAccount.currency_code !== 'COP') {
    redirect('/transacciones/nueva?error=' + encodeURIComponent('La compra del mercado está registrada en COP. Selecciona una cuenta en COP.'))
  }

  if (purchaseDraftId) {
    const { error } = await supabase.rpc('confirm_shopping_purchase', {
      p_draft_id: purchaseDraftId,
      p_occurred_at: occurred_at,
      // PostgreSQL permits NULL here; generated RPC types cannot express argument nullability.
      p_category_id: (category_id || null) as string,
      p_account_id: account_id,
      p_wallet_id: (wallet_id || null) as string,
      p_description: (description || null) as string,
      p_is_necessary: is_necessary as boolean,
      p_submission_id: submission_id as string,
    })
    if (error) {
      if (error.message.includes('Uno o más artículos cambiaron') || error.message.includes('La selección cambió')) {
        redirect('/mercado?error=' + encodeURIComponent('La lista cambió desde que preparaste la compra. Selecciona de nuevo las listas y prepara una compra actualizada.'))
      }
      redirect('/transacciones/nueva?purchase_draft_id=' + purchaseDraftId + '&error=' + encodeURIComponent('No pudimos registrar la compra. Verifica la cuenta, su categoría y el disponible antes de intentarlo de nuevo.'))
    }
    revalidatePath('/transacciones')
    revalidatePath('/')
    revalidatePath('/mercado')
    redirect('/transacciones')
  }

  const { error } = await supabase.from('transactions').insert({
    user_id: user!.id,
    occurred_at,
    type,
    category_id,
    account_id,
    wallet_id,
    destination_account_id,
    destination_amount,
    source_cop_rate: sourceCopRate.rate,
    source_cop_rate_date: sourceCopRate.date,
    source_cop_rate_source: sourceCopRate.source,
    destination_cop_rate: destinationCopRate?.rate ?? null,
    destination_cop_rate_date: destinationCopRate?.date ?? null,
    destination_cop_rate_source: destinationCopRate?.source ?? null,
    destination_wallet_id,
    destination_category_id,
    description,
    amount,
    is_necessary,
    source: 'manual',
    status: 'confirmada',
    savings_operation,
    submission_id,
  })

  if (error) {
    if (error.code === '23505' && submission_id) {
      revalidatePath('/transacciones')
      revalidatePath('/')
      redirect('/transacciones')
    }
    redirect('/transacciones/nueva?error=' + encodeURIComponent('No pudimos registrar el movimiento. Revisa los datos e inténtalo de nuevo.'))
  }

  revalidatePath('/transacciones')
  revalidatePath('/')
  redirect('/transacciones')
}

export async function updateTransaction(formData: FormData) {
  const supabase = await createClient()
  const id = formData.get('id') as string
  if (!id) redirect('/transacciones')
  const { data: existingTransaction } = await supabase.from('transactions').select('type').eq('id', id).maybeSingle()
  if (!existingTransaction) redirect('/transacciones')

  const occurred_at = formData.get('occurred_at') as string
  const type = formData.get('type') as TransactionType
  const savings_operation = (formData.get('savings_operation') as SavingsOperation) || null
  const category_id = (formData.get('category_id') as string) || null
  const account_id = formData.get('account_id') as string
  const wallet_id = (formData.get('wallet_id') as string) || null
  const destination_account_id = (formData.get('destination_account_id') as string) || null
  const destination_wallet_id = (formData.get('destination_wallet_id') as string) || null
  const destination_category_id = (formData.get('destination_category_id') as string) || null
  const description = (formData.get('description') as string) || null
  const amount = Number(formData.get('amount'))
  const destinationAmountRaw = formData.get('destination_amount')
  const destination_amount = destinationAmountRaw ? Number(destinationAmountRaw) : null
  const isNecessaryRaw = formData.get('is_necessary') as string | null
  const is_necessary = !isNecessaryRaw ? null : isNecessaryRaw === 'true'

  if (!id || !validTransactionFields(occurred_at, type, amount, description) || !account_id
    || (type === 'Ahorro' && existingTransaction.type !== 'Ahorro')
    || (type === 'Ahorro' && !savings_operation)
    || ((type === 'Gasto' || type === 'Ingreso' || type === 'Transferencia') && !category_id)
    || (type === 'Transferencia' && (!destination_account_id || !destination_category_id))) {
    redirect(`/transacciones/${id}?error=` + encodeURIComponent('Completa fecha, tipo, cuenta y un monto válido.'))
  }

  if (type === 'Transferencia' && isSameTransferLocation(account_id, wallet_id, destination_account_id!, destination_wallet_id)) {
    redirect(`/transacciones/${id}?error=` + encodeURIComponent('El origen y el destino deben ser ubicaciones diferentes.'))
  }

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: sourceAccount } = await supabase.from('accounts').select('currency_code').eq('id', account_id).eq('user_id', user.id).maybeSingle()
  const { data: destinationAccount } = destination_account_id
    ? await supabase.from('accounts').select('currency_code').eq('id', destination_account_id).eq('user_id', user.id).maybeSingle()
    : { data: null }
  const isConversion = type === 'Transferencia' && sourceAccount?.currency_code !== destinationAccount?.currency_code
  if (!sourceAccount || (type === 'Transferencia' && !destinationAccount)
    || (isConversion && (destination_amount === null || !Number.isFinite(destination_amount) || destination_amount <= 0))
    || (!isConversion && destination_amount !== null)) {
    redirect(`/transacciones/${id}?error=` + encodeURIComponent('Revisa las cuentas, sus monedas y el monto recibido.'))
  }
  const sourceCopRate = sourceAccount ? readCopRate(formData, 'source', sourceAccount.currency_code, occurred_at) : null
  const destinationCopRate = type === 'Transferencia' && destinationAccount
    ? readCopRate(formData, 'destination', destinationAccount.currency_code, occurred_at)
      ?? (destinationAccount.currency_code === sourceAccount?.currency_code ? sourceCopRate : null)
    : null
  if (!sourceCopRate || (type === 'Transferencia' && !destinationCopRate)) {
    redirect(`/transacciones/${id}?error=` + encodeURIComponent('Ingresa una tasa de referencia COP válida para cada moneda extranjera involucrada.'))
  }

  const { error } = await supabase
    .from('transactions')
    .update({ occurred_at, type, savings_operation: type === 'Ahorro' ? savings_operation : null, category_id, account_id, wallet_id, destination_account_id, destination_wallet_id, destination_category_id, description, amount, destination_amount, is_necessary, source_cop_rate: sourceCopRate.rate, source_cop_rate_date: sourceCopRate.date, source_cop_rate_source: sourceCopRate.source, destination_cop_rate: destinationCopRate?.rate ?? null, destination_cop_rate_date: destinationCopRate?.date ?? null, destination_cop_rate_source: destinationCopRate?.source ?? null })
    .eq('id', id)

  if (error) {
    redirect(`/transacciones/${id}?error=` + encodeURIComponent('No pudimos guardar el movimiento. Revisa los datos e inténtalo de nuevo.'))
  }

  revalidatePath('/transacciones')
  revalidatePath(`/transacciones/${id}`)
  revalidatePath('/')
  revalidatePath('/presupuestos/categorias')
  revalidatePath('/cuentas')
  redirect('/transacciones')
}

export async function deleteTransaction(formData: FormData) {
  const supabase = await createClient()
  const id = formData.get('id') as string

  const { error } = await supabase.from('transactions').delete().eq('id', id)
  if (error) throw error

  revalidatePath('/transacciones')
  revalidatePath('/')
  revalidatePath('/presupuestos/categorias')
  revalidatePath('/cuentas')
  redirect('/transacciones')
}
