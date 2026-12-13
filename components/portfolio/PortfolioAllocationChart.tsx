'use client'

import { useMemo, useState } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { formatMoney } from '@/lib/finance/currency'

export type AllocationPosition = { id: string; assetType: string; broker: string; currency: string; value: number | null }

const colors = ['#315440', '#b96a4c', '#c69b45', '#718b68', '#8d694b', '#a7a779', '#647b77']
const labels: Record<string, string> = { stock: 'Acciones', etf: 'ETF', fund: 'Fondos de inversión', crypto: 'Criptoactivos', fixed_income: 'Renta fija', real_estate: 'Inmuebles', cash: 'Efectivo', other: 'Otros activos' }

export function PortfolioAllocationChart({ positions }: { positions: AllocationPosition[] }) {
  const currencies = useMemo(() => Array.from(new Set(positions.map(item => item.currency))), [positions])
  const [currency, setCurrency] = useState(currencies[0] ?? '')
  const [groupBy, setGroupBy] = useState<'type' | 'broker'>('type')
  const selectedCurrency = currencies.includes(currency) ? currency : currencies[0] ?? ''
  const valued = positions.filter(item => item.currency === selectedCurrency && item.value !== null && item.value > 0)
  const unavailable = positions.filter(item => item.currency === selectedCurrency && item.value === null).length
  const grouped = new Map<string, number>()
  for (const item of valued) {
    const label = groupBy === 'type' ? labels[item.assetType] ?? 'Otros activos' : item.broker
    grouped.set(label, (grouped.get(label) ?? 0) + item.value!)
  }
  const slices = Array.from(grouped, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  const visible = slices.length > 7 ? [...slices.slice(0, 6), { name: 'Otros', value: slices.slice(6).reduce((sum, item) => sum + item.value, 0) }] : slices
  const total = visible.reduce((sum, item) => sum + item.value, 0)

  return <section aria-labelledby="portfolio-allocation-heading" className="surface-card p-5 sm:p-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h2 id="portfolio-allocation-heading" className="font-serif text-xl text-ledger-text">Cómo se distribuye tu portafolio</h2><p className="mt-1 text-sm text-ledger-muted">Cada moneda se muestra por separado. Solo entran posiciones con valoración conocida.</p></div>
      <div className="flex flex-wrap gap-2">
        <label className="text-xs text-ledger-muted">Moneda<select className="input mt-1 block" value={selectedCurrency} onChange={event => setCurrency(event.target.value)}>{currencies.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
        <label className="text-xs text-ledger-muted">Agrupar por<select className="input mt-1 block" value={groupBy} onChange={event => setGroupBy(event.target.value as 'type' | 'broker')}><option value="type">Tipo de activo</option><option value="broker">Broker</option></select></label>
      </div>
    </div>
    {total > 0 ? <div className="mt-4 grid items-center gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="h-64 min-w-0" aria-hidden="true"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={visible} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="82%" paddingAngle={2} isAnimationActive={false}>{visible.map((item, index) => <Cell key={item.name} fill={colors[index % colors.length]} stroke="#fffdf7" strokeWidth={2} />)}</Pie><Tooltip formatter={(value) => formatMoney(Number(value), selectedCurrency)} /></PieChart></ResponsiveContainer></div>
      <div><p className="text-sm text-ledger-muted">Total valorado · {selectedCurrency}</p><p className="text-2xl font-semibold text-ledger-green">{formatMoney(total, selectedCurrency)}</p><ul className="mt-3 divide-y divide-ledger-line" aria-label={`Distribución del portafolio en ${selectedCurrency}`}>{visible.map((item, index) => <li key={item.name} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="flex items-center gap-2"><i aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: colors[index % colors.length] }} />{item.name}</span><span className="text-right tabular-nums">{formatMoney(item.value, selectedCurrency)} <span className="text-ledger-muted">· {Math.round(item.value / total * 100)}%</span></span></li>)}</ul></div>
    </div> : <p className="mt-4 text-sm text-ledger-muted">Todavía no hay valores conocidos en {selectedCurrency} para mostrar su distribución.</p>}
    {unavailable > 0 && <p className="mt-3 text-xs text-ledger-muted">{unavailable} {unavailable === 1 ? 'posición no tiene' : 'posiciones no tienen'} valoración y {unavailable === 1 ? 'queda' : 'quedan'} fuera del gráfico.</p>}
  </section>
}
