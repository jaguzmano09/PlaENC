'use server'

import { readFundUnit } from '@/lib/portfolio/linked-prices'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { decryptTriiTokens } from '@/lib/trii/vault'
import { previewTriiQuote, previewTriiQuotes, searchTriiInstruments, type TriiTokens } from '@/lib/trii/client'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { todayInBogota } from '@/lib/date-utils'
import { parsePositions } from '@/lib/portfolio/csv'
import { compareManualStockValuation } from '@/lib/portfolio/manual-price-change'
import { mergeInstrumentCandidates, matchesInstrumentQuery, candidateQuoteKey, quoteWatchKeys, type InstrumentCandidate } from '@/lib/portfolio/instrument-candidates'
import { keepsNewerValuation, needsUpdatedHoldingValue } from '@/lib/portfolio/valuation-guard'
import { preserveEstimatedFundUnits } from '@/lib/portfolio/fund-estimate'
import { validManualActivity } from '@/lib/portfolio/manual-activity-validation'

export async function recordActivity(form: FormData) {
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) redirect('/login')
  const get = (key: string) => String(form.get(key) ?? '').trim()
  const currency_code = get('currency_code').toUpperCase()
  const movement = get('movement_type')
  const soldCost = movement === 'sell' && get('sold_cost') ? Number(get('sold_cost')) : null
  if (!get('remove') && !validManualActivity({ broker: get('broker_name'), asset: get('asset_name'),
    movement, date: get('occurred_at'), today: todayInBogota(), currency: currency_code,
    amount: get('amount'), quantity: get('quantity'), soldCost: get('sold_cost') })) {
    redirect('/inversiones?error=activity#manual-activity')
  }
  if (!get('remove') && form.has('apply_position')) {
    const {error} = await db.rpc('apply_manual_portfolio_trade', {
      p_request_id: get('request_id'), p_position_id: get('position_id'), p_version: get('position_version'),
      p_type: movement, p_date: get('occurred_at'), p_amount: Number(get('amount')), p_quantity: Number(get('quantity')),
    })
    if (error) redirect('/inversiones?error=linked_trade#manual-activity')
    revalidatePath('/inversiones')
    redirect('/inversiones?saved=linked_trade#manual-activity')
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

export async function verifyPrice(ticker:string, exchange:string, currency:string) {
  if (typeof ticker !== 'string' || !/^[A-Z][A-Z0-9.-]{0,13}$/.test(ticker)) return null
  const region = exchange === 'US' && currency === 'USD' ? 'us' : exchange === 'CB' && currency === 'COP' ? 'local' : null
  if (!region) return null
  const db = await createClient()
  const {data:{user}} = await db.auth.getUser()
  if (!user) return null
  try {
    const {data} = await createServiceRoleClient().from('portfolio_provider_connections')
      .select('token_ciphertext,granted_scopes').eq('user_id',user.id).eq('provider','trii').maybeSingle()
    if (!data?.granted_scopes.includes('market:read')) return null
    const quote = await previewTriiQuote(decryptTriiTokens<TriiTokens>(data.token_ciphertext),data.granted_scopes,'trii:watch:' + region + ':' + ticker)
    if (!quote?.unit_price || !quote.quoted_at) return null
    return {price:quote.unit_price, at:quote.quoted_at, delayed:quote.quote_delayed, open:quote.market_open}
  } catch { return null }
}

export async function searchInstruments(query: string, market: string) {
  if (typeof query !== 'string' || !query.trim() || query.length > 80 || !['auto','US','CB','world'].includes(market)) return null
  const db = await createClient()
  if (!(await db.auth.getUser()).data.user) return null
  const term = query.trim().toUpperCase()
  let triiCandidates: InstrumentCandidate[] = []
  let triiQuoteSession: { tokens: TriiTokens; scopes: string[] } | null = null
  try {
    const {data:connection}=await createServiceRoleClient().from('portfolio_provider_connections')
      .select('token_ciphertext,granted_scopes').eq('user_id',(await db.auth.getUser()).data.user!.id).eq('provider','trii').maybeSingle()
    if(connection?.granted_scopes.includes('market:read')) {
      const tokens=decryptTriiTokens<TriiTokens>(connection.token_ciphertext)
      triiQuoteSession={tokens,scopes:connection.granted_scopes}
      triiCandidates=await searchTriiInstruments(tokens,query,market) as InstrumentCandidate[]
    }
  } catch { triiCandidates=[] }
  if(['auto','US','CB','world'].includes(market)) {
    const {data:snapshot}=await db.from('portfolio_snapshots').select('id,captured_at')
      .eq('provider','trii').eq('broker_name','Trii').order('captured_at',{ascending:false}).limit(1).maybeSingle()
    if(snapshot) {
      const {data:rows}=await db.from('portfolio_snapshot_positions').select('provider_asset_id,asset_name,asset_type,ticker,quantity,current_value,currency_code,unit_price,quoted_at')
        .eq('snapshot_id',snapshot.id)
      const saved=(rows??[]).filter(row=>['stock','etf'].includes(row.asset_type)
        && matchesInstrumentQuery({ticker:row.ticker,name:row.asset_name},query))
        .filter(row=>{const isUs=row.provider_asset_id.includes(':us:');return market==='auto'||market==='world'||(market==='US'&&isUs)||(market==='CB'&&!isUs)})
        .map(row=>({name:row.asset_name,ticker:row.ticker??'',figi:row.provider_asset_id,exchange:row.provider_asset_id.includes(':us:')?'US':'CB',type:row.asset_type,currency:row.currency_code,
          securityType:row.asset_type==='etf'?'ETF':'Common Stock',participation:'',description:row.asset_name,triiCompatible:true,quoteVerified:false,verifiedPrice:null,
          lastPrice:row.unit_price??(row.quantity>0&&row.current_value!==null?row.current_value/row.quantity:null),lastPriceDate:row.quoted_at??snapshot.captured_at})) as InstrumentCandidate[]
      triiCandidates=[...triiCandidates,...saved]
    }
    // A linked manual position owns the last price this member actually saw.
    // Trii search or the newest snapshot may no longer return the instrument,
    // so the search result must still offer that dated value instead of
    // claiming there is no price at all.
    const {data:linked}=await db.from('portfolio_positions')
      .select('asset_name,asset_type,ticker,quantity,current_value,currency_code,pricing_key,valued_at')
      .like('pricing_key','trii:watch:%')
    const linkedCandidates=(linked??[]).flatMap(row=>{
      const key=row.pricing_key??''
      const region=key.includes(':us:')?'US':key.includes(':local:')?'CB':null
      if(!region||!['stock','etf'].includes(row.asset_type))return []
      if(market==='US'&&region!=='US')return []
      if(market==='CB'&&region!=='CB')return []
      const unitPrice=row.quantity>0&&row.current_value!==null?Number(row.current_value)/Number(row.quantity):null
      return [{name:row.asset_name,ticker:row.ticker??key.split(':').at(-1)??'',figi:key,exchange:region,
        type:row.asset_type,currency:row.currency_code,securityType:row.asset_type==='etf'?'ETF':'Common Stock',participation:'',
        description:'Posición vinculada en PlaENC',triiCompatible:true,quoteVerified:false,verifiedPrice:null,
        lastPrice:unitPrice!==null&&Number.isFinite(unitPrice)&&unitPrice>0?unitPrice:null,lastPriceDate:row.valued_at}] as InstrumentCandidate[]
    }).filter(item=>matchesInstrumentQuery(item,query))
    triiCandidates=[...triiCandidates,...linkedCandidates]
  }
  // Quote every candidate through Trii, not only the provider search hits. A
  // stored position is often the only way an instrument (ANT held outside Trii)
  // reaches the list, and the member must see Trii's price next to the Trii
  // compatibility, not a value derived from a manual balance.
  if(triiQuoteSession) {
    const keys=quoteWatchKeys(triiCandidates)
    if(keys.length) {
      try {
        const quotes=await previewTriiQuotes(triiQuoteSession.tokens,triiQuoteSession.scopes,keys)
        const byKey=new Map(keys.map((key,index)=>[key,quotes[index]??null]))
        triiCandidates=triiCandidates.map(item=>{
          const quote=byKey.get(candidateQuoteKey(item)??'')??null
          return {...item,quoteVerified:Boolean(quote),verifiedPrice:quote?.unit_price??null}
        })
      } catch { /* Keep the stored date and value as historical evidence only. */ }
    }
  }
  const fundQuery = /\b(FIC|MPF|FONDO|ACCIONES USA)\b/.test(term)
  async function searchManager() {
    const url = new URL('https://www.datos.gov.co/resource/qhpu-8ixx.json')
    const since = new Date(Date.now()-30*86400000).toISOString().slice(0,10)
    url.search = new URLSearchParams({
      '$select':'distinct nombre_patrimonio,nombre_entidad,codigo_negocio,tipo_participacion',
      '$where':"upper(nombre_entidad) like 'ACCIONES Y VALORES %' AND fecha_corte > '"+since+"T00:00:00'",
      '$limit':'100',
    }).toString()
    try {
      const res = await fetch(url,{signal:AbortSignal.timeout(6000),next:{revalidate:3600}})
      if (!res.ok) return null
      const rows = await res.json()
      const normalize = (name:string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase()
      const words = normalize(term).replace('ACCIONES Y VALORES','').trim().split(/\s+/).filter(w=>!['FIC','FONDO','MPF','123532'].includes(w))
      return (rows as Record<string,string>[]).filter(r=>/^\d+$/.test(r.codigo_negocio) && /^\d+$/.test(r.tipo_participacion)
        && (term !== '123532' || r.codigo_negocio==='123532')
        && words.every(w=>normalize(r.nombre_patrimonio).includes(w))).map(r=>({ticker:'', exchange:'SFC',type:'fund',currency:'',securityType:'FIC',name:r.nombre_patrimonio,
          description:r.nombre_entidad,figi:r.codigo_negocio,participation:r.tipo_participacion}))
    } catch {return null}
  }
  if (term.includes('ACCIONES Y VALORES') || term==='123532' || /\bMPF\b/.test(term) || (fundQuery && /\bVOO\b/.test(term))) return searchManager()
  const markets = [{exchCode:'US',currency:'USD'}, {exchCode:'CB',currency:'COP'}]
  const selected = markets.filter(m => market === 'auto' || m.exchCode === market)
  async function request(path: string, body: unknown) {
    const response = await fetch('https://api.openfigi.com/v3/' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(6500), cache: 'no-store',
    })
    if (!response.ok) throw new Error('Instrument search unavailable')
    return response.json()
  }
  function parse(data: unknown, currency = '') {
    if (!Array.isArray(data)) return []
    return data.flatMap((item: Record<string,unknown>) => {
      const {name,figi,ticker,exchCode,securityType,securityType2} = item
      if (typeof name !== 'string' || name.length > 120 || typeof figi !== 'string' || !/^BBG[A-Z0-9]{9}$/.test(figi)
        || typeof ticker !== 'string' || ticker.length > 24 || typeof exchCode !== 'string') return []
      const type = securityType === 'Common Stock' || securityType === 'ADR' ? 'stock'
        : securityType === 'ETP' && /\bETF\b/i.test(name) ? 'etf'
        : securityType !== 'ETP' && securityType2 === 'Mutual Fund' ? 'fund' : ''
      if (!type) return []
      return [{name,figi,ticker,exchange:exchCode,type,currency,securityType:String(securityType),participation:'',
        // Trii quotes the Colombian and US venues used by this adapter. Other
        // listings stay visible but are not presented as Trii-compatible.
        triiCompatible: exchCode==='US'||exchCode==='CB',
        description: figi === 'BBG0136WM1M4' ? 'Nu Holdings · Nubank, acción clase A' : name}]
    })
  }
  try {
    if (selected.length && /^[A-Z][A-Z0-9.-]{0,13}$/.test(term)) {
      const response = await request('mapping', selected.map(m => ({idType:'TICKER',idValue:term,...m})))
      const exact = selected.flatMap((m,i) => parse(response[i]?.data,m.currency)
        .filter(item => item.exchange === m.exchCode && item.ticker.toUpperCase() === term))
      if (exact.length) return mergeInstrumentCandidates(triiCandidates,exact.slice(0,20) as InstrumentCandidate[],term === 'VOO' && market === 'auto' ? await searchManager() as InstrumentCandidate[] ?? [] : [],query)
    }
    const scope = selected.length === 1 ? selected[0] : undefined
    const response = await request('search',{query:term === 'NUBANK' ? 'NU HOLDINGS' : term,marketSecDes:'Equity',...scope})
    const candidates = parse(response.data,scope?.currency).filter(item => !fundQuery || item.type === 'fund').sort((a,b) => Number(b.ticker === term) - Number(a.ticker === term)).slice(0,20)
    if (market !== 'auto') return mergeInstrumentCandidates(triiCandidates,candidates as InstrumentCandidate[],[],query)
    const jobs = candidates.flatMap(item => markets.filter(m=>m.exchCode===item.exchange)
      .map(m=>({idType:'TICKER',idValue:item.ticker,...m}))).slice(0,10)
    if (jobs.length) {
      try {
        const mapped = await request('mapping',jobs)
        jobs.forEach((job,i)=> {
          const matches = parse(mapped[i]?.data,job.currency)
          for (const item of candidates) if (matches.some(match=>match.figi===item.figi && match.exchange===item.exchange && match.ticker===item.ticker)) item.currency=job.currency
        })
      } catch { /* Keep unconfirmed listings available for manual entry. */ }
    }
    return mergeInstrumentCandidates(triiCandidates,candidates as InstrumentCandidate[],[],query)
  } catch { return mergeInstrumentCandidates(triiCandidates,[],[],query) }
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
    || !/^[A-Z]{3,5}$/.test(currencyCode) || notes.length > 500
    || (isFund && (costBasis <= 0 || !validContributionDate))) redirect(`${PORTFOLIO_PATH}?error=invalid`)

  let pricingKey: string | null = null
  let units: number | null = null
  let sourceDate: string | null = null
  let fundQuoteValue: number | null = null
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
    if ((/^\d+$/.test(ticker) && ticker !== code) || !quote || quote.key !== key || !/^\d+(?:\.\d{1,10})?$/.test(raw) || !(units > 0 && units < 1e14)
      || units * quote.price >= 1e14) redirect('/inversiones?error=pricing')
    pricingKey = key
    fundQuoteValue = units * quote.price
    sourceDate = quote.day + 'T12:00:00-05:00'
  }
  const existingPosition = id
    ? await supabase.from('portfolio_positions')
      .select('asset_name, asset_type, ticker, quantity, current_value, currency_code, valued_at, pricing_key, fund_units, fund_units_estimated, price_checked_at')
      .eq('id', id).eq('user_id', user.id).maybeSingle()
    : null
  if (existingPosition?.error || (id && !existingPosition?.data)) redirect(`${PORTFOLIO_PATH}?error=save`)

  const previous = existingPosition?.data
  // Re-selecting the same instrument often rewrites the display name (Trii and
  // OpenFIGI use different labels), so the identity check relies on the symbol
  // when both rows have one. Otherwise the previous valuation would be dropped
  // and the position would disappear from totals until the next sync.
  const same = previous && previous.currency_code === currencyCode && previous.asset_type === assetType
    && ((previous.ticker ?? '') === ticker
      || (!previous.ticker && !ticker && previous.asset_name === assetName))
  if (previous && needsUpdatedHoldingValue({sameIdentity: Boolean(same), isFund, previousQuantity: previous.quantity,
    nextQuantity: quantity, previousValue: previous.current_value, suppliedValue: currentValue})) {
    redirect('/inversiones?error=quantity_value#manual-activity')
  }
  if (same && !pricingKey && previous.pricing_key?.startsWith('sfc:') && currentValue === null) {
    pricingKey = previous.pricing_key
    units = previous.fund_units
  }
  let keptOlderFundCut = false
  if (fundQuoteValue !== null && sourceDate) {
    if (keepsNewerValuation(previous?.valued_at, sourceDate) && previous?.current_value !== null && previous?.current_value !== undefined) {
      // The SFC publishes a cut that can lag the balance the member already has.
      // Link the fund for future cuts but keep the newer stored value.
      currentValue = previous.current_value
      keptOlderFundCut = true
    } else {
      currentValue = fundQuoteValue
    }
  }
  if (same && currentValue === null) currentValue = previous.current_value
  const valuedAt = keptOlderFundCut ? previous?.valued_at ?? null
    : same && currentValue === previous.current_value ? previous.valued_at
    : currentValue === null ? null : new Date().toISOString()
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
    valued_at: sourceDate && !keptOlderFundCut ? sourceDate : valuedAt,
    pricing_key: pricingKey, fund_units: units, fund_units_estimated: preserveEstimatedFundUnits({sameIdentity:Boolean(same),previousEstimated:previous?.fund_units_estimated ?? false,previousKey:previous?.pricing_key ?? null,nextKey:pricingKey,confirmedNewUnits:formData.has('follow_fund')}), price_checked_at: sourceDate ? new Date().toISOString() : same && pricingKey === previous.pricing_key ? previous.price_checked_at : null,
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
  redirect(`${PORTFOLIO_PATH}?saved=${keptOlderFundCut ? 'fund_kept' : '1'}`)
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
  let keptOlderFundCut = false
  if (get('mode') === 'fund' && row.asset_type === 'fund') {
    const [,code,kind] = get('key').split(':')
    const unit = await readFundUnit(code,kind)
    const units = Number(get('units'))
    if (!unit || unit.key !== get('key') || !(units > 0 && units < 1e14) || !/^\d+(?:\.\d{1,10})?$/.test(get('units'))) redirect(fail)
    const sourceDate = unit.day+'T12:00:00-05:00'
    // Linking the fund must not roll the balance back to an older SFC cut. Keep
    // the stored value and let the scheduled refresh replace it when a newer
    // cut is published.
    keptOlderFundCut = keepsNewerValuation(row.valued_at, sourceDate) && row.current_value !== null && Number(row.current_value) > 0
    price = {pricing_key:unit.key,fund_units:units,
      current_value:keptOlderFundCut ? Number(row.current_value) : units * unit.price,
      valued_at:keptOlderFundCut && row.valued_at ? row.valued_at : sourceDate}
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
    ...(price ?? {pricing_key:null,fund_units:null}), fund_units_estimated:false, change_pct:null, change_compared_at:null,
    price_checked_at:price ? now : null, updated_at:now,
  }).eq('user_id',user.id).eq('id',row.id).eq('updated_at',row.updated_at).select('id').single()
  if (result.error) redirect(fail)
  revalidatePath('/inversiones')
  redirect(`/inversiones?saved=${keptOlderFundCut ? 'fund_kept' : 'pricing'}#manual-activity`)
}
