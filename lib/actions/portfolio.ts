'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isSupportedCurrency } from '@/lib/finance/currency'

const PORTFOLIO_PATH = '/inversiones'
const ASSET_TYPES = ['stock', 'etf', 'crypto', 'fixed_income', 'real_estate', 'cash', 'other'] as const

export async function savePortfolioPosition(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const id = String(formData.get('id') ?? '')
  const assetName = String(formData.get('asset_name') ?? '').trim()
  const assetType = String(formData.get('asset_type') ?? '') as typeof ASSET_TYPES[number]
  const brokerName = String(formData.get('broker_name') ?? '').trim()
  const ticker = String(formData.get('ticker') ?? '').trim().toUpperCase()
  const quantity = Number(formData.get('quantity'))
  const costBasis = Number(formData.get('cost_basis'))
  const valueRaw = String(formData.get('current_value') ?? '').trim()
  const currentValue = valueRaw ? Number(valueRaw) : null
  const currencyCode = String(formData.get('currency_code') ?? '').trim().toUpperCase()
  const notes = String(formData.get('notes') ?? '').trim()

  if (assetName.length < 1 || assetName.length > 120 || !ASSET_TYPES.includes(assetType)
    || brokerName.length < 1 || brokerName.length > 100 || ticker.length > 24
    || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(costBasis) || costBasis < 0
    || quantity > 1e12 || costBasis > 1e12 || quantity * costBasis > 1e14
    || (currentValue !== null && (!Number.isFinite(currentValue) || currentValue < 0 || currentValue > 1e14))
    || !isSupportedCurrency(currencyCode) || notes.length > 500) redirect(`${PORTFOLIO_PATH}?error=invalid`)

  const values = {
    asset_name: assetName,
    asset_type: assetType,
    broker_name: brokerName,
    ticker: ticker || null,
    quantity,
    cost_basis: costBasis,
    current_value: currentValue,
    currency_code: currencyCode,
    valued_at: currentValue === null ? null : new Date().toISOString(),
    notes: notes || null,
    updated_at: new Date().toISOString(),
  }
  const result = id
    ? await supabase.from('portfolio_positions').update(values).eq('id', id).eq('user_id', user.id)
    : await supabase.from('portfolio_positions').insert({ ...values, user_id: user.id })
  if (result.error) redirect(`${PORTFOLIO_PATH}?error=save`)
  revalidatePath(PORTFOLIO_PATH)
  redirect(`${PORTFOLIO_PATH}?saved=1`)
}

export async function deletePortfolioPosition(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const id = String(formData.get('id') ?? '')
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect(`${PORTFOLIO_PATH}?error=invalid`)
  const { error } = await supabase.from('portfolio_positions').delete().eq('id', id).eq('user_id', user.id)
  if (error) redirect(`${PORTFOLIO_PATH}?error=delete`)
  revalidatePath(PORTFOLIO_PATH)
  redirect(PORTFOLIO_PATH)
}
