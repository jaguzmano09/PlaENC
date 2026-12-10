'use client'

import { useEffect, useRef, useState } from 'react'
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatMoney } from '@/lib/finance/currency'
import type { DailyFlow } from '@/lib/data/dashboard-charts'

type Day = DailyFlow & { name: string }
export type DailyMovementSeries = { currency: string; data: Day[] }
const emptyDays: Day[] = []

const measures = [
  { key: 'expense', label: 'Gastos', color: '#4c6636' },
  { key: 'income', label: 'Ingresos', color: '#a47838' },
  { key: 'transferIn', label: 'Transferencias recibidas', color: '#637b88' },
  { key: 'transferOut', label: 'Transferencias enviadas', color: '#9b6d6d' },
] as const

export default function DailyMovementChart({ series }: { series: DailyMovementSeries[] }) {
  const [selectedCurrency, setSelectedCurrency] = useState('COP')
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const plotScroll = useRef<HTMLDivElement>(null)
  const active = series.find((item) => item.currency === selectedCurrency) ?? series[0]
  const days = active?.data ?? emptyDays
  const currency = active?.currency ?? 'COP'
  const activityDays = days.filter((day) => measures.some((measure) => day[measure.key] > 0))
  const chosen = days.find((day) => day.name === selectedDay) ?? activityDays.at(-1) ?? days.at(-1)
  const money = (value: number) => formatMoney(value, currency)
  const compact = (value: number) => new Intl.NumberFormat('es-CO', { notation: 'compact', maximumFractionDigits: 1 }).format(value)

  useEffect(() => {
    const scroll = plotScroll.current
    const index = days.findIndex((day) => day.name === chosen?.name)
    if (scroll && index >= 0 && days.length > 1) {
      scroll.scrollLeft = index / (days.length - 1) * (scroll.scrollWidth - scroll.clientWidth)
    }
  }, [chosen?.name, currency, days])

  return <article className="context-chart context-chart--movements">
    <h3 className="text-base font-semibold text-ledger-text">Ritmo diario</h3>
    <p className="mt-1 text-sm text-ledger-muted">Barras para gastos e ingresos; líneas para transferencias. Cada importe conserva su tipo y moneda.</p>
    {series.length > 1 && <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Moneda del gráfico diario">{series.map((item) => <button key={item.currency} type="button" aria-pressed={currency === item.currency} onClick={() => { setSelectedCurrency(item.currency); setSelectedDay(null) }} className={`min-h-10 rounded-lg border px-3 text-sm font-semibold ${currency === item.currency ? 'border-ledger-green bg-ledger-green/10 text-ledger-green' : 'border-ledger-line text-ledger-muted'}`}>{item.currency}</button>)}</div>}
    <div className="mt-4 flex flex-wrap gap-3 text-xs text-ledger-muted" aria-label="Leyenda del gráfico">{measures.map((measure) => <span key={measure.key} className="inline-flex items-center gap-1.5"><i aria-hidden="true" className={measure.key.startsWith('transfer') ? 'h-0.5 w-4' : 'h-2.5 w-2.5 rounded-sm'} style={{ background: measure.color }} />{measure.label}</span>)}</div>
    {activityDays.length === 0 ? <p className="mt-5 rounded-lg border border-ledger-line bg-ledger-paper/50 p-4 text-sm text-ledger-muted">Aún no hay movimientos confirmados en {currency} para este período.</p> : <>
      <div className="mt-4 flex items-end justify-between gap-3">
        <label className="text-xs text-ledger-muted">Consultar día<select className="input mt-1 block min-h-10" value={chosen?.name ?? ''} onChange={(event) => setSelectedDay(event.target.value)}>{days.map((day) => <option key={day.name} value={day.name}>Día {day.name}</option>)}</select></label>
        <span className="text-xs text-ledger-muted">Montos en {currency}</span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-live="polite">{measures.map((measure) => <div key={measure.key} className="rounded-lg border border-ledger-line/70 bg-white/70 p-2.5"><dt className="text-xs text-ledger-muted">{measure.label}</dt><dd className="mt-1 break-words text-sm font-semibold tabular-nums text-ledger-text">{money(chosen?.[measure.key] ?? 0)}</dd></div>)}</dl>
      <p className="context-chart__mobile-hint">Desliza el gráfico para ver todos los días.</p>
      <div ref={plotScroll} className="context-chart__plot-scroll" role="region" aria-label={`Movimientos diarios en ${currency}`} tabIndex={0}><div className="context-chart__plot">
        <ResponsiveContainer width="100%" height="100%"><ComposedChart data={days} margin={{ top: 14, right: 12, bottom: 6, left: 0 }} onClick={(state) => { if (state?.activeLabel) setSelectedDay(String(state.activeLabel)) }}>
          <CartesianGrid vertical={false} stroke="var(--origin-line)" strokeDasharray="2 5" />
          <XAxis dataKey="name" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
          <YAxis width={52} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={compact} />
          <Tooltip formatter={(value, name) => [money(Number(value)), String(name)]} labelFormatter={(label) => `Día ${String(label)}`} contentStyle={{ borderColor: '#d8d0c2', borderRadius: 10, fontSize: 12 }} />
          {chosen && <ReferenceLine x={chosen.name} stroke="var(--origin-roast)" strokeDasharray="3 4" />}
          {measures.filter((measure) => !measure.key.startsWith('transfer')).map((measure) => <Bar key={measure.key} dataKey={measure.key} name={measure.label} fill={measure.color} radius={[3, 3, 0, 0]} maxBarSize={16} isAnimationActive={false} />)}
          {measures.filter((measure) => measure.key.startsWith('transfer')).map((measure) => <Line key={measure.key} type="linear" dataKey={measure.key} name={measure.label} stroke={measure.color} strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />)}
        </ComposedChart></ResponsiveContainer>
      </div></div>
      <details className="mt-3 text-sm text-ledger-muted"><summary className="cursor-pointer text-ledger-green underline underline-offset-2">Ver totales del período</summary><dl className="mt-3 grid gap-2 sm:grid-cols-2">{measures.map((measure) => <div key={measure.key} className="flex justify-between gap-3"><dt>{measure.label}</dt><dd className="tabular-nums text-ledger-text">{money(days.reduce((sum, day) => sum + day[measure.key], 0))}</dd></div>)}</dl></details>
    </>}
  </article>
}
