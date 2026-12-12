'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isSupportedCurrency } from '@/lib/finance/currency'

const RECURRING_PATH = '/pagos-recurrentes'
const RECURRENCES = ['weekly', 'monthly', 'quarterly', 'annual', 'every_n_days'] as const

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(`${value}T00:00:00Z`))) return false
  return new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
}

export async function saveRecurringObligation(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const id = String(formData.get('id') ?? '')
  const name = String(formData.get('name') ?? '').trim()
  const description = String(formData.get('description') ?? '').trim()
  const recurrence = String(formData.get('recurrence') ?? '') as typeof RECURRENCES[number]
  const intervalRaw = String(formData.get('interval_days') ?? '')
  const intervalDays = recurrence === 'every_n_days' && intervalRaw ? Number(intervalRaw) : null
  const startDate = String(formData.get('start_date') ?? '')
  const endDateRaw = String(formData.get('end_date') ?? '')
  const endDate = endDateRaw || null
  const amountRaw = String(formData.get('expected_amount') ?? '')
  const expectedAmount = amountRaw ? Number(amountRaw) : null
  const expectedAmountKind = String(formData.get('expected_amount_kind') ?? 'unknown')
  const currencyCode = String(formData.get('currency_code') ?? 'COP').trim().toUpperCase()

  if (name.length < 1 || name.length > 120 || description.length > 500
    || !RECURRENCES.includes(recurrence) || !validDate(startDate)
    || (endDate && (!validDate(endDate) || endDate < startDate))
    || (recurrence === 'every_n_days' ? !intervalDays || intervalDays < 1 || intervalDays > 365 : intervalDays !== null)
    || !['fixed', 'estimated', 'unknown'].includes(expectedAmountKind)
    || (expectedAmount === null ? expectedAmountKind !== 'unknown' : (!Number.isFinite(expectedAmount) || expectedAmount <= 0 || expectedAmount >= 1e12 || expectedAmountKind === 'unknown'))
    || !isSupportedCurrency(currencyCode)) {
    redirect(`${RECURRING_PATH}?error=invalid`)
  }

  const values = {
    user_id: user.id,
    name,
    description: description || null,
    recurrence,
    interval_days: intervalDays,
    start_date: startDate,
    end_date: endDate,
    expected_amount: expectedAmount,
    expected_amount_kind: expectedAmountKind,
    currency_code: currencyCode,
    updated_at: new Date().toISOString(),
  }

  let result
  if (id) {
    const { data: existing, error: existingError } = await supabase.from('recurring_obligations').select('recurrence, interval_days, start_date, end_date').eq('id', id).eq('user_id', user.id).maybeSingle()
    if (existingError || !existing) redirect(`${RECURRING_PATH}?error=save`)
    const scheduleChanged = existing.recurrence !== recurrence || existing.interval_days !== intervalDays || existing.start_date !== startDate || existing.end_date !== endDate
    if (scheduleChanged) {
      const { data: linked, error: linkedError } = await supabase.from('transactions').select('id').eq('recurring_obligation_id', id).limit(1)
      if (linkedError) redirect(`${RECURRING_PATH}?error=save`)
      if (linked?.length) redirect(`${RECURRING_PATH}?error=schedule_locked`)
    }
    result = await supabase.from('recurring_obligations').update(values).eq('id', id).eq('user_id', user.id)
  } else {
    result = await supabase.from('recurring_obligations').insert(values)
  }
  if (result.error) redirect(`${RECURRING_PATH}?error=save`)
  revalidatePath(RECURRING_PATH)
  revalidatePath('/')
  redirect(`${RECURRING_PATH}?saved=1`)
}

export async function setRecurringObligationState(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const id = String(formData.get('id') ?? '')
  const action = String(formData.get('action') ?? '')
  if (!/^[0-9a-f-]{36}$/i.test(id) || !['pause', 'resume', 'archive'].includes(action)) redirect(`${RECURRING_PATH}?error=invalid`)
  const now = new Date().toISOString()
  const values = action === 'archive'
    ? { archived_at: now, updated_at: now }
    : { paused_at: action === 'pause' ? now : null, updated_at: now }
  const { error } = await supabase.from('recurring_obligations').update(values).eq('id', id).eq('user_id', user.id)
  if (error) redirect(`${RECURRING_PATH}?error=save`)
  revalidatePath(RECURRING_PATH)
  revalidatePath('/')
  redirect(RECURRING_PATH)
}
