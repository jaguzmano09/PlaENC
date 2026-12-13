import { isSupportedCurrency } from '@/lib/finance/currency'

export const header = 'broker;activo;tipo;simbolo;moneda;unidades;costo_unitario;valor_total;fecha_aporte'
export function parsePositions(csv: string) {
  const [first, ...lines] = csv.trim().split(/\r?\n/)
  if (first !== header || !lines.length || lines.length > 100 || csv.length > 50000) throw Error('Usa la plantilla con entre 1 y 100 posiciones.')
  const seen = new Set<string>()
  return lines.map((line, index) => {
    const fields = line.split(';').map(value => value.trim())
    const [broker_name, asset_name, asset_type, symbol, currency_code, units, cost, value, date] = fields
    const fund = asset_type === 'fund'
    const quantity = fund ? 1 : Number(units)
    const cost_basis = Number(cost)
    const current_value = value ? Number(value) : null
    const key = JSON.stringify([broker_name, symbol || asset_name, currency_code]).toLowerCase()
    if (fields.length !== 9 || !broker_name || !asset_name || broker_name.length > 100 || asset_name.length > 120 || symbol.length > 24
      || !['stock','fund','crypto','cash','etf','other','real_estate','fixed_income'].includes(asset_type)
      || !isSupportedCurrency(currency_code) || seen.has(key)
      || [cost, ...(fund ? [] : [units]), ...(value ? [value] : [])].some(n => !/^\d+(\.\d{1,6})?$/.test(n))
      || quantity <= 0 || quantity > 1e12 || cost_basis > 1e12 || quantity * cost_basis >= 1e14 || (current_value ?? 0) >= 1e14
      || (fund ? units || !cost_basis || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date : date))
      throw Error('Revisa la fila ' + (index + 2) + '. Comprueba los campos y posibles duplicados.')
    seen.add(key)
    return { broker_name, asset_name, asset_type, ticker: symbol.toUpperCase() || null, currency_code, quantity, cost_basis, current_value, contribution_date: date || null }
  })
}
