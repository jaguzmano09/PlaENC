'use client'

import { useMemo, useState } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { formatMoney } from '@/lib/finance/currency'

export type AllocationPosition = { id: string; name: string; assetType: string; broker: string; currency: string; value: number | null; estimated?: boolean }
type ChartRate = { rateToCop: number; rateDate: string }
const COMBINED_COP = 'COP_ESTIMATE'

const colors = ['#315440', '#b96a4c', '#c69b45', '#718b68', '#8d694b', '#a7a779', '#647b77']
const labels: Record<string, string> = { stock: 'Acciones', etf: 'ETF', fund: 'Fondos de inversión', crypto: 'Criptoactivos', fixed_income: 'Renta fija', real_estate: 'Inmuebles', cash: 'Efectivo', other: 'Otros activos' }

export function PortfolioAllocationChart({ positions, rates }: { positions: AllocationPosition[]; rates: Record<string, ChartRate> }) {
  const currencies = useMemo(() => Array.from(new Set(positions.map(item => item.currency))), [positions])
  const canCombine = currencies.length > 1 && currencies.every(code => Boolean(rates[code]))
  const [currency, setCurrency] = useState(canCombine ? COMBINED_COP : currencies[0] ?? '')
  const [groupBy, setGroupBy] = useState<'instrument' | 'type' | 'broker'>('instrument')
  const selectedCurrency = currency === COMBINED_COP && canCombine ? COMBINED_COP : currencies.includes(currency) ? currency : currencies[0] ?? ''
  const isCombined = selectedCurrency === COMBINED_COP
  const displayCurrency = isCombined ? 'COP' : selectedCurrency
  const [filter, setFilter] = useState('')
  const [selectedSlice, setSelectedSlice] = useState<string | null>(null)
  const types = Array.from(new Set(positions.map(item => item.assetType)))
  const active = types.includes(filter) ? filter : ''
  const selectedPositions = positions.filter(item => (isCombined || item.currency === selectedCurrency) && (!active || item.assetType === active))
  const valued = selectedPositions.filter(item => item.value !== null && item.value > 0)
  const unavailable = selectedPositions.filter(item => item.value === null).length
  const grouped = new Map<string, number>()
  for (const item of valued) {
    const label = groupBy === 'instrument' ? item.name + ' · ' + (labels[item.assetType] ?? item.assetType) : groupBy === 'type' ? labels[item.assetType] ?? 'Otros activos' : item.broker
    const value = item.value! * (isCombined ? rates[item.currency].rateToCop : 1)
    grouped.set(label, (grouped.get(label) ?? 0) + value)
  }
  const slices = Array.from(grouped, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  const visible = slices
  const total = visible.reduce((sum, item) => sum + item.value, 0)
  const selected = visible.find(item => item.name === selectedSlice) ?? null

  return <section aria-labelledby="portfolio-allocation-heading" className="surface-card p-5 sm:p-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h2 id="portfolio-allocation-heading" className="font-serif text-xl text-ledger-text">Cómo se distribuye tu portafolio</h2><p className="mt-1 text-sm text-ledger-muted">{isCombined ? 'Distribución conjunta estimada en COP. Puedes volver a cada moneda original.' : 'Distribución en la moneda original. Solo entran posiciones con valoración conocida.'}</p></div>
      <div className="flex flex-wrap gap-2">
        <label className="min-w-0 max-w-full text-xs text-ledger-muted">Mostrar<select className="input mt-1 block w-full min-w-0" value={active} onChange={event => {
          const type = event.target.value
          setFilter(type)
          setSelectedSlice(null)
          if (type && !isCombined && !positions.some(item => item.assetType === type && item.currency === selectedCurrency)) {
            setCurrency(positions.find(item => item.assetType === type)?.currency ?? selectedCurrency)
          }
        }}><option value="">Todos los activos</option>{types.map(type => <option key={type} value={type}>{labels[type] ?? type}</option>)}</select></label>
        <label className="min-w-0 max-w-full text-xs text-ledger-muted">Vista<select className="input mt-1 block w-full min-w-0" value={selectedCurrency} onChange={event => { setCurrency(event.target.value); setSelectedSlice(null) }}>{canCombine && <option value={COMBINED_COP}>Conjunto · COP estimado</option>}{currencies.map(item => <option key={item} value={item}>{item} original</option>)}</select></label>
        <label className="min-w-0 max-w-full text-xs text-ledger-muted">Agrupar por<select className="input mt-1 block w-full min-w-0" value={groupBy} onChange={event => { setGroupBy(event.target.value as 'instrument' | 'type' | 'broker'); setSelectedSlice(null) }}><option value="instrument">Instrumento</option><option value="type">Tipo de activo</option><option value="broker">Broker</option></select></label>
      </div>
    </div>
    <p className="mt-3 text-sm text-ledger-muted">Selecciona una porción o su nombre para ver cuánto representa del total valorado.</p>
    {selectedPositions.some(item => item.estimated && item.value !== null) && <p role="status" className="mt-3 rounded-xl border border-amber-800/20 bg-amber-50/80 p-3 text-sm text-amber-900">La distribución y el total incluyen fondos con participaciones aproximadas. Confirma las unidades y la clase en Posiciones para mejorar la precisión.</p>}
    {unavailable > 0 && <div role="status" className="mt-3 rounded-xl border border-amber-800/20 bg-amber-50/80 p-4 text-sm text-ledger-text">
      <p className="font-semibold">Distribución parcial: {unavailable} {unavailable === 1 ? 'inversión necesita valoración' : 'inversiones necesitan valoración'}</p>
      <p className="mt-1">{selectedPositions.filter(item => item.value === null).map(item => `${item.name} · ${item.broker}`).join(', ')}.</p>
      <p className="mt-1">No se incluyen en el gráfico ni en el total valorado hasta tener un precio o valor registrado.</p>
      <a className="mt-2 inline-block font-semibold text-ledger-green underline" href="/inversiones?view=positions#manual-activity">Revisar posiciones y actualizar valores</a>
    </div>}
    {total > 0 ? <div className="mt-4 grid items-center gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="relative h-64 min-w-0"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={visible} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="82%" paddingAngle={visible.length > 12 ? 0 : 1} isAnimationActive={false}>{visible.map((item, index) => <Cell key={item.name} fill={colors[index] ?? 'hsl(' + (index * 137.5 % 360) + ' 44% 42%)'} stroke="#fffdf7" strokeWidth={selectedSlice === item.name ? 4 : 2} style={{ cursor: 'pointer' }} onClick={() => setSelectedSlice(selectedSlice === item.name ? null : item.name)} />)}</Pie><Tooltip content={({ active: tooltipActive, payload }) => {
        const item = payload?.[0]?.payload as { name?: string; value?: number } | undefined
        if (!tooltipActive || !item || typeof item.value !== 'number' || total <= 0) return null
        return <div className="rounded-xl border border-ledger-line bg-white px-3 py-2 text-sm shadow-lg"><p className="font-semibold text-ledger-text">{item.name}</p><p className="mt-1 tabular-nums">{formatMoney(item.value, displayCurrency)} · {(item.value / total * 100).toLocaleString('es-CO', { maximumFractionDigits: 2 })}%</p></div>
      }} /></PieChart></ResponsiveContainer>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-content-center text-center text-ledger-green">
          <strong className="text-lg tabular-nums">{selected ? (selected.value / total * 100).toLocaleString('es-CO',{maximumFractionDigits:2}) + '%' : visible.length}</strong>
          <span className="text-xs">{selected ? 'del total' : visible.length === 1 ? 'segmento' : 'segmentos'}</span>
        </div>
      </div>
      <div><p className="text-sm text-ledger-muted">{isCombined ? 'Total valorado · COP estimado' : `Total valorado · ${displayCurrency}`}</p><p className="text-2xl font-semibold text-ledger-green">{formatMoney(total, displayCurrency)}</p>{selected && <p role="status" className="mt-3 rounded-xl border border-ledger-green/20 bg-ledger-green/5 px-3 py-2 text-sm text-ledger-text">{selected.name}: <strong>{formatMoney(selected.value, displayCurrency)}</strong> · <strong>{(selected.value / total * 100).toLocaleString('es-CO', { maximumFractionDigits: 2 })}%</strong> de la selección</p>}<ul className="mt-3 divide-y divide-ledger-line" aria-label={`Distribución del portafolio en ${displayCurrency}${isCombined ? ' estimado' : ''}`}>{visible.map((item, index) => <li key={item.name} className="py-1"><button type="button" aria-pressed={selectedSlice === item.name} onClick={() => setSelectedSlice(selectedSlice === item.name ? null : item.name)} className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 aria-pressed:bg-ledger-green/10 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-green"><span className="flex min-w-0 items-center gap-2 [overflow-wrap:anywhere]"><i aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: colors[index] ?? 'hsl(' + (index * 137.5 % 360) + ' 44% 42%)' }} />{item.name}</span><span className="text-right tabular-nums [overflow-wrap:anywhere]">{formatMoney(item.value, displayCurrency)} <span className="text-ledger-muted">· {(item.value / total * 100).toLocaleString('es-CO',{maximumFractionDigits:2})}%</span></span></button></li>)}</ul></div>
    </div> : <p className="mt-4 text-sm text-ledger-muted">Todavía no hay valores conocidos en {displayCurrency} para mostrar su distribución.</p>}
    {isCombined && <p className="mt-3 text-xs text-ledger-muted">Tasas de referencia: {currencies.filter(code => code !== 'COP').map(code => `${code} ${rates[code].rateDate}`).join(' · ')}. El gráfico es informativo; no representa dinero disponible.</p>}
  </section>
}
