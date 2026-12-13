'use server'

import { readFundUnit } from '@/lib/portfolio/linked-prices'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isSupportedCurrency } from '@/lib/finance/currency'
import { todayInBogota } from '@/lib/date-utils'
import { parsePositions } from '@/lib/portfolio/csv'
import { compareManualStockValuation } from '@/lib/portfolio/manual-price-change'

export async function recordActivity(form: FormData) {
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) redirect('/login')
  const get = (key: string) => String(form.get(key) ?? '').trim()
  const currency_code = get('currency_code').toUpperCase()
  const movement = get('movement_type')
  const soldCost = movement === 'sell' && get('sold_cost') ? Number(get('sold_cost')) : null
  if (!get('remove') && (!isSupportedCurrency(currency_code)
    || !['buy','sell','deposit','withdrawal','dividend','fee'].includes(movement)
    || (soldCost !== null && (!Number.isFinite(soldCost) || soldCost < 0.000001 || soldCost >= 1e14))
    || !Number.isFinite(Number(get('amount'))) || Number(get('amount')) <= 0)) {
    redirect('/inversiones?error=activity#manual-activity')
  }
  const { error } = get('remove')
    ? await db.from('portfolio_manual_activity').delete().eq('user_id',user.id).eq('id',get('remove'))
    : await db.from('portfolio_manual_activity').insert({
      user_id: user.id, broker_name: get('broker_name'), asset_name: get('asset_name'),
      movement_type: movement, sold_cost: soldCost, occurred_at: get('occurred_at'), currency_code,
      amount: Number(get('amount')), quantity: get('quantity') ? Number(get('quantity')) : null,
    })
  if (error) redirect('/inversiones?error=activity')
  revalidatePath('/inversiones')
  redirect('/inversiones?saved=activity#manual-activity')
}

export async function searchInstruments(query: string, type: string) {
  if (typeof query !== 'string' || query.trim().length < 3 || query.length > 80 || !['stock','fund','etf'].includes(type)) return null
  const db = await createClient()
  if (!(await db.auth.getUser()).data.user) return null
  try {
    const response = await fetch('https://api.openfigi.com/v3/search', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: query.trim(), securityType2: type === 'stock' ? 'Common Stock' : 'Mutual Fund' }),
      signal: AbortSignal.timeout(6500), cache: 'no-store',
    })
    if (!response.ok) return null
    const { data } = await response.json()
    if (!Array.isArray(data)) return null
    return data.flatMap((item: Record<string,unknown>) => {
      const { name, figi, ticker, exchCode, securityType } = item
      if (typeof name !== 'string' || name.length > 120 || typeof figi !== 'string' || !/^BBG[A-Z0-9]{9}$/.test(figi)
        || typeof securityType !== 'string' || (type === 'stock' ? securityType !== 'Common Stock' : type === 'fund' ? securityType === 'ETP' : securityType !== 'ETP')) return []
      return [{ name, figi, ticker: typeof ticker === 'string' ? ticker : '', exchange: typeof exchCode === 'string' ? exchCode : '', securityType }]
    }).slice(0,20)
  } catch { return null }
}

export async function importPositions(form: FormData) {
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) redirect('/login')
  let rows
  try { rows = parsePositions(String(form.get('csv') ?? '')) }
  catch { redirect('/inversiones?error=invalid') }
  const { data, error } = await db.from('portfolio_positions').select('asset_name,ticker,broker_name,currency_code').eq('user_id', user.id)
  if (error || rows.some(row => (row.contribution_date && row.contribution_date > todayInBogota()) ||
    data.some(old => old.currency_code === row.currency_code && old.broker_name.toLowerCase() === row.broker_name.toLowerCase()
      && (old.ticker || old.asset_name).toLowerCase() === (row.ticker || row.asset_name).toLowerCase()))) redirect('/inversiones?error=csv')
  const result = await db.from('portfolio_positions').insert(rows.map(row => ({
    ...row, user_id: user.id, valued_at: row.current_value === null ? null : new Date().toISOString(),
  })))
  if (result.error) redirect('/inversiones?error=save')
  revalidatePath('/inversiones')
  redirect('/inversiones?saved=csv')
}

const PORTFOLIO_PATH = '/inversiones'
const ASSET_TYPES = ['stock', 'etf', 'fund', 'crypto', 'fixed_income', 'real_estate', 'cash', 'other'] as const

export async function savePortfolioPosition(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const id = String(formData.get('id') ?? '')
  if (id && !/^[0-9a-f-]{36}$/i.test(id)) redirect(`${PORTFOLIO_PATH}?error=invalid`)
  const assetName = String(formData.get('asset_name') ?? '').trim()
  const assetType = String(formData.get('asset_type') ?? '') as typeof ASSET_TYPES[number]
  const brokerName = String(formData.get('broker_name') ?? '').trim()
  const ticker = String(formData.get('ticker') ?? '').trim().toUpperCase()
  const isFund = assetType === 'fund'
  const quantity = isFund ? 1 : Number(formData.get('quantity'))
  const costBasis = isFund ? Number(formData.get('contribution_amount')) : Number(formData.get('cost_basis'))
  const contributionDate = isFund ? String(formData.get('contribution_date') ?? '') : null
  const validContributionDate = contributionDate !== null
    && /^\d{4}-\d{2}-\d{2}$/.test(contributionDate)
    && Number.isFinite(Date.parse(`${contributionDate}T12:00:00Z`))
    && new Date(`${contributionDate}T12:00:00Z`).toISOString().slice(0, 10) === contributionDate
    && contributionDate <= todayInBogota()
  const valueRaw = String(formData.get('current_value') ?? '').trim()
  let currentValue = valueRaw ? Number(valueRaw) : null
  const currencyCode = String(formData.get('currency_code') ?? '').trim().toUpperCase()
  const notes = String(formData.get('notes') ?? '').trim()

  if (assetName.length < 1 || assetName.length > 120 || !ASSET_TYPES.includes(assetType)
    || brokerName.length < 1 || brokerName.length > 100 || ticker.length > 24
    || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(costBasis) || costBasis < 0
    || quantity > 1e12 || costBasis > 1e12 || quantity * costBasis > 1e14
    || (currentValue !== null && (!Number.isFinite(currentValue) || currentValue < 0 || currentValue > 1e14))
    || !isSupportedCurrency(currencyCode) || notes.length > 500
    || (isFund && (costBasis <= 0 || !validContributionDate))) redirect(`${PORTFOLIO_PATH}?error=invalid`)

  let pricingKey: string | null = null
  let units: number | null = null
  let sourceDate: string | null = null
  if (formData.has('follow_price')) {
    const symbol = String(formData.get('market_symbol') ?? '').trim().toUpperCase()
    if (!['stock','etf'].includes(assetType) || !['USD','COP'].includes(currencyCode)
      || !/^[A-Z][A-Z0-9.-]{0,13}$/.test(symbol) || /^BBG[A-Z0-9]{9}$/.test(symbol)) redirect('/inversiones?error=pricing')
    pricingKey = 'trii:watch:' + (currencyCode === 'USD' ? 'us:' : 'local:') + symbol
  } else if (isFund && formData.has('follow_fund')) {
    const key = String(formData.get('follow_fund'))
    const [,code,kind] = key.split(':')
    const quote = await readFundUnit(code,kind)
    const raw = String(formData.get('fund_units'))
    units = Number(raw)
    if (!quote || quote.key !== key || !/^\d+(?:\.\d{1,10})?$/.test(raw) || !(units > 0 && units < 1e14)
      || units * quote.price >= 1e14) redirect('/inversiones?error=pricing')
    pricingKey = key
    currentValue = units * quote.price
    sourceDate = quote.day + 'T12:00:00-05:00'
  }
  const existingPosition = id
    ? await supabase.from('portfolio_positions')
      .select('asset_name, asset_type, ticker, quantity, current_value, currency_code, valued_at')
      .eq('id', id).eq('user_id', user.id).maybeSingle()
    : null
  if (existingPosition?.error || (id && !existingPosition?.data)) redirect(`${PORTFOLIO_PATH}?error=save`)

  const valuedAt = currentValue === null ? null : new Date().toISOString()
  const currentValuation = {
    asset_name: assetName,
    asset_type: assetType,
    ticker: ticker || null,
    quantity,
    current_value: currentValue,
    currency_code: currencyCode,
    valued_at: valuedAt,
  }
  const priceChange = existingPosition?.data
    ? compareManualStockValuation(existingPosition.data, currentValuation)
    : { change_pct: null, change_compared_at: null }

  const values = {
    asset_name: assetName,
    asset_type: assetType,
    broker_name: brokerName,
    ticker: ticker || null,
    quantity,
    cost_basis: costBasis,
    contribution_date: contributionDate,
    current_value: currentValue,
    currency_code: currencyCode,
    valued_at: sourceDate ?? valuedAt,
    pricing_key: pricingKey, fund_units: units, price_checked_at: sourceDate ? new Date().toISOString() : null,
    change_pct: priceChange.change_pct,
    change_compared_at: priceChange.change_compared_at,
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

export async function lookupFundUnit(code: string, participation: string) {
  if (![code, participation].every(value => typeof value === 'string' && /^\d{1,12}$/.test(value))) return null
  const db = await createClient()
  if (!(await db.auth.getUser()).data.user) return null
  return readFundUnit(code,participation)
}

export async function linkPrice(form: FormData) {
  const db = await createClient()
  const {data:{user}} = await db.auth.getUser()
  if (!user) redirect('/login')
  const get = (key:string) => String(form.get(key) ?? '').trim()
  const fail = '/inversiones?error=pricing'
  const {data:row} = await db.from('portfolio_positions').select('*').eq('user_id',user.id).eq('id',get('id')).maybeSingle()
  if (!row || row.updated_at !== get('version')) redirect(fail)
  let price: { pricing_key:string; fund_units:number|null; current_value:number; valued_at:string } | null = null
  if (get('mode') === 'fund' && row.asset_type === 'fund') {
    const [,code,kind] = get('key').split(':')
    const unit = await readFundUnit(code,kind)
    const units = Number(get('units'))
    if (!unit || unit.key !== get('key') || !(units > 0 && units < 1e14) || !/^\d+(?:\.\d{1,10})?$/.test(get('units'))) redirect(fail)
    price = {pricing_key:unit.key,fund_units:units,current_value:units * unit.price,valued_at:unit.day+'T12:00:00-05:00'}
  } else if (get('mode') === 'share' && ['stock','etf'].includes(row.asset_type)) {
    const {data:q} = await db.from('portfolio_snapshot_positions').select('*')
      .eq('id',get('quote')).eq('user_id',user.id).eq('currency_code',row.currency_code)
      .eq('asset_type',row.asset_type).eq('price_source','quote').maybeSingle()
    if (!q?.provider_asset_id.startsWith('trii:') || !q.unit_price || !q.quoted_at || q.unit_price <= 0) redirect(fail)
    price = {pricing_key:q.provider_asset_id,fund_units:null,current_value:row.quantity*q.unit_price,valued_at:q.quoted_at}
  } else if (get('mode') !== 'manual') redirect(fail)
  if (price && !(price.current_value > 0 && price.current_value < 1e14)) redirect(fail)
  const now = new Date().toISOString()
  const result = await db.from('portfolio_positions').update({
    ...(price ?? {pricing_key:null,fund_units:null}), change_pct:null, change_compared_at:null,
    price_checked_at:price ? now : null, updated_at:now,
  }).eq('user_id',user.id).eq('id',row.id).eq('updated_at',row.updated_at).select('id').single()
  if (result.error) redirect(fail)
  revalidatePath('/inversiones')
  redirect('/inversiones?saved=pricing#manual-activity')
}
