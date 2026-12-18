import { createHash } from 'node:crypto'
import { todayInBogota } from '@/lib/date-utils'
import type { createServiceRoleClient } from '@/lib/supabase/server'
import type { NormalizedPosition } from '@/lib/trii/client'
import { keepsNewerValuation } from '@/lib/portfolio/valuation-guard'
import { planShareRefresh } from '@/lib/portfolio/share-refresh-plan'

type Service = ReturnType<typeof createServiceRoleClient>

export async function readFundUnit(code: string, participation: string) {
  if (![code, participation].every(value => /^\d{1,12}$/.test(value))) return null
  const url = new URL('https://www.datos.gov.co/resource/qhpu-8ixx.json')
  url.search = new URLSearchParams({
    codigo_negocio: code, tipo_participacion: participation,
    '$select': 'nombre_patrimonio,nombre_entidad,fecha_corte,valor_unidad_operaciones,principal_compartimento',
    '$order': 'fecha_corte DESC', '$limit': '2',
  }).toString()
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6000), next: { revalidate: 3600 } })
    if (!response.ok) return null
    const rows = await response.json()
    if (!Array.isArray(rows) || !rows.length) return null
    const [row, previous] = rows
    const day = row.fecha_corte?.slice(0, 10)
    const price = Number(row.valor_unidad_operaciones)
    if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day > todayInBogota()
      || previous?.fecha_corte === row.fecha_corte || !Number.isFinite(price) || price <= 0
      || typeof row.nombre_patrimonio !== 'string' || typeof row.nombre_entidad !== 'string') return null
    if (code === '123532' && (!/^Acciones y Valores S\.A\.\s+Comisionistas de Bolsa$/i.test(row.nombre_entidad.trim())
      || !/^FONDO DE INVERSI[ÓO]N COLECTIVA ACCIONES USA VOO$/i.test(row.nombre_patrimonio.trim()))) return null
    const identity = createHash('sha256').update(JSON.stringify([row.nombre_patrimonio,row.nombre_entidad,row.principal_compartimento])).digest('hex')
    return { key: ['sfc', code, participation, identity].join(':'), day, price, name: row.nombre_patrimonio as string, manager: row.nombre_entidad as string,
      compartment: String(row.principal_compartimento ?? 'Sin dato') }
  } catch {
    return null
  }
}

export async function refreshFunds(db: Service) {
  const {data, error} = await db.from('portfolio_positions')
    .select('id,user_id,pricing_key,fund_units,updated_at,valued_at')
    .like('pricing_key','sfc:%').order('price_checked_at',{nullsFirst:true}).limit(10)
  if (error) return false
  const results = await Promise.all(data.map(async row => {
    const [,code,kind] = row.pricing_key!.split(':')
    const quote = await readFundUnit(code,kind)
    const now = new Date().toISOString()
    const value = Number(row.fund_units) * Number(quote?.price)
    const date = quote && quote.day + 'T12:00:00-05:00'
    const valid = quote && quote.key === row.pricing_key && value > 0 && value < 1e14
    const newer = valid && date && !keepsNewerValuation(row.valued_at, date)
    const result = await db.from('portfolio_positions').update({
      price_checked_at: now, ...(newer ? {current_value:value,valued_at:date,updated_at:now} : {})
    }).eq('id',row.id).eq('user_id',row.user_id).eq('updated_at',row.updated_at)
    return Boolean(valid && !result.error)
  }))
  return results.every(Boolean)
}

export async function refreshShares(db: Service, owner: string, quotes: NormalizedPosition[], watch: string[]) {
  const {data,error} = await db.from('portfolio_positions')
    .select('id,pricing_key,asset_type,currency_code,current_value,quantity,valued_at,updated_at')
    .eq('user_id',owner).like('pricing_key','trii:%')
  if (error) return false
  const results = await Promise.all(data.map(async row => {
    const matches = quotes.filter(q => q.provider_asset_id === row.pricing_key && q.currency_code === row.currency_code
      && (row.pricing_key?.startsWith('trii:watch:') || q.asset_type === row.asset_type) && q.price_source === 'quote')
    const q = matches[0]
    const selected = !row.pricing_key?.startsWith('trii:watch:') || watch.includes(row.pricing_key)
    const plan = planShareRefresh({selected, quoteTime:matches.length === 1 ? q?.quoted_at : null,
      unitPrice:matches.length === 1 ? q?.unit_price : null, previousTime:row.valued_at})
    if (plan === 'skip') return true
    if (plan === 'missing' || plan === 'unchanged') {
      const result = await db.from('portfolio_positions').update({price_checked_at:new Date().toISOString()})
        .eq('id',row.id).eq('user_id',owner).eq('updated_at',row.updated_at)
      return plan === 'unchanged' && !result.error
    }
    if (!q?.quoted_at || !q.unit_price) return false
    const value = row.quantity * q.unit_price
    if (!(value > 0 && value < 1e14)) return false
    const change = row.current_value && row.valued_at ? (value / row.current_value - 1) * 100 : null
    const now = new Date().toISOString()
    const result = await db.from('portfolio_positions').update({
      current_value:value, valued_at:q.quoted_at, price_checked_at:now, updated_at:now,
      change_pct:change, change_compared_at:change === null ? null : row.valued_at,
    }).eq('id',row.id).eq('user_id',owner).eq('updated_at',row.updated_at)
    return !result.error
  }))
  return results.every(Boolean)
}
