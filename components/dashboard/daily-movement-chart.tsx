'use client'

import { useEffect, useRef, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatMoney } from '@/lib/finance/currency'
import type { DailyFlow } from '@/lib/data/dashboard-charts'

type Day = DailyFlow & { name: string }
export type DailyMovementSeries = { currency: string; data: Day[] }
const emptyDays: Day[] = []

const measures = [
  { key: 'income', label: 'Ingresos', color: '#a47838' },
  { key: 'transferIn', label: 'Transferencias recibidas', color: '#637b88' },
  { key: 'expense', label: 'Gastos', color: '#4c6636' },
  { key: 'transferOut', label: 'Transferencias enviadas', color: '#9b6d6d' },
] as const

export default function DailyMovementChart({ series }: { series: DailyMovementSeries[] }) {
  const [selectedCurrency, setSelectedCurrency] = useState('COP')
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [selectedMeasure, setSelectedMeasure] = useState<'all' | (typeof measures)[number]['key']>('all')
  const plotScroll = useRef<HTMLDivElement>(null)
  const active = series.find((item) => item.currency === selectedCurrency) ?? series[0]
  const days = active?.data ?? emptyDays
  const currency = active?.currency ?? 'COP'
  const activityDays = days.filter((day) => measures.some((measure) => day[measure.key] > 0))
  const measure = measures.find((item) => item.key === selectedMeasure) ?? measures[0]
  const measureDays = selectedMeasure === 'all' ? activityDays : days.filter((day) => day[measure.key] > 0)
  const chosen = days.find((day) => day.name === selectedDay) ?? measureDays.at(-1) ?? activityDays.at(-1) ?? days.at(-1)
  const money = (value: number) => formatMoney(value, currency)
  const compact = (value: number) => new Intl.NumberFormat('es-CO', { notation: 'compact', maximumFractionDigits: 1 }).format(value)

  useEffect(() => {
    const selectCurrency = (event: Event) => {
      const currency = (event as CustomEvent<unknown>).detail
      if (typeof currency === 'string' && series.some((item) => item.currency === currency)) {
        setSelectedCurrency(currency)
        setSelectedDay(null)
      }
    }
    window.addEventListener('dashboard:select-daily-currency', selectCurrency)
    return () => window.removeEventListener('dashboard:select-daily-currency', selectCurrency)
  }, [series])

  useEffect(() => {
    const scroll = plotScroll.current
    const index = days.findIndex((day) => day.name === chosen?.name)
    if (scroll && index >= 0 && days.length > 1) {
      scroll.scrollLeft = index / (days.length - 1) * (scroll.scrollWidth - scroll.clientWidth)
    }
  }, [chosen?.name, currency, days])

  return <article id="daily-movement-chart" className="context-chart context-chart--movements">
    <h3 className="text-base font-semibold text-ledger-text">Ritmo diario</h3>
    <p className="mt-1 text-sm text-ledger-muted">Compara todos tus movimientos o selecciona uno para verlo por separado.</p>
    {series.length > 1 && <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Moneda del gráfico diario">{series.map((item) => <button key={item.currency} type="button" aria-pressed={currency === item.currency} onClick={() => { setSelectedCurrency(item.currency); setSelectedDay(null) }} className={`min-h-10 rounded-lg border px-3 text-sm font-semibold ${currency === item.currency ? 'border-ledger-green bg-ledger-green/10 text-ledger-green' : 'border-ledger-line text-ledger-muted'}`}>{item.currency}</button>)}</div>}
    {activityDays.length === 0 ? <p id="daily-movement-plot" data-chart-plot className="mt-5 rounded-lg border border-ledger-line bg-ledger-paper/50 p-4 text-sm text-ledger-muted">Aún no hay movimientos confirmados en {currency} para este período.</p> : <>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-ledger-muted">Movimiento<select className="input mt-1 block min-h-11" value={selectedMeasure} onChange={(event) => { setSelectedMeasure(event.target.value as typeof selectedMeasure); setSelectedDay(null) }}><option value="all">Todos los movimientos</option>{measures.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
        <label className="text-xs text-ledger-muted">Consultar día<select className="input mt-1 block min-h-11" value={chosen?.name ?? ''} onChange={(event) => setSelectedDay(event.target.value)}>{days.map((day) => <option key={day.name} value={day.name}>Día {day.name}</option>)}</select></label>
      </div>
      {selectedMeasure === 'all' ? <div className="daily-movement__all"><p aria-live="polite">Día {chosen?.name} · movimientos confirmados en {currency}</p><div className="daily-movement__groups">{[{ label: 'Entradas', items: measures.slice(0, 2) }, { label: 'Salidas', items: measures.slice(2) }].map((group) => {
        const activeItems = group.items.filter((item) => (chosen?.[item.key] ?? 0) !== 0)
        const total = group.items.reduce((sum, item) => sum + (chosen?.[item.key] ?? 0), 0)
        return <section key={group.label}><h4>{group.label}</h4><p className="daily-movement__total" aria-live="polite"><span>Total</span><strong>{money(total)}</strong></p>{activeItems.length ? <details><summary>Ver detalle<span className="sr-only"> de {group.label.toLowerCase()}</span></summary><dl>{activeItems.map((item) => <div key={item.key}><dt><i style={{ backgroundColor: item.color }} />{item.label}</dt><dd>{money(chosen?.[item.key] ?? 0)}</dd></div>)}</dl></details> : <p className="daily-movement__empty">Sin movimientos</p>}</section>
      })}</div><p className="daily-movement__note">Las transferencias aparecen como entrada o salida de cada cuenta; no representan ingresos ni gastos de consumo.</p></div> : <>
        <div className="daily-movement__selected" aria-live="polite"><span>Día {chosen?.name} · {measure.label}</span><strong>{money(chosen?.[measure.key] ?? 0)}</strong><small>{currency} · valores confirmados</small></div>
        <details className="daily-movement__other-values"><summary>Ver otros movimientos de este día</summary><dl>{measures.filter((item) => item.key !== measure.key).map((item) => <div key={item.key}><dt>{item.label}</dt><dd>{money(chosen?.[item.key] ?? 0)}</dd></div>)}</dl></details>
      </>}
      {selectedMeasure === 'all' && <ul className="daily-movement__legend" aria-label="Colores de los movimientos">{measures.map((item) => <li key={item.key}><i aria-hidden="true" style={{ backgroundColor: item.color }} />{item.label}</li>)}</ul>}
      <p className="context-chart__mobile-hint">Desliza horizontalmente para explorar los días.</p>
      <div id="daily-movement-plot" ref={plotScroll} data-chart-plot className="context-chart__plot-scroll" role="region" aria-label={`Movimientos diarios en ${currency}`} tabIndex={0}><div className="context-chart__plot">
        <ResponsiveContainer width="100%" height="100%"><BarChart data={days} margin={{ top: 14, right: 12, bottom: 6, left: 0 }} onClick={(state) => { if (state?.activeLabel) setSelectedDay(String(state.activeLabel)) }}>
          <CartesianGrid vertical={false} stroke="var(--origin-line)" strokeDasharray="2 5" />
          <XAxis dataKey="name" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
          <YAxis width={52} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={compact} />
          <Tooltip formatter={(value, name) => [money(Number(value)), String(name)]} labelFormatter={(label) => `Día ${String(label)}`} contentStyle={{ borderColor: '#d8d0c2', borderRadius: 10, fontSize: 12 }} />
          {chosen && <ReferenceLine x={chosen.name} stroke="var(--origin-roast)" strokeDasharray="3 4" />}
          {(selectedMeasure === 'all' ? measures : [measure]).map((item) => <Bar key={item.key} dataKey={item.key} name={item.label} fill={item.color} stackId={selectedMeasure === 'all' ? (item.key === 'income' || item.key === 'transferIn' ? 'entries' : 'exits') : undefined} radius={selectedMeasure === 'all' ? 0 : [4, 4, 0, 0]} maxBarSize={selectedMeasure === 'all' ? 16 : 24} isAnimationActive={false} />)}
        </BarChart></ResponsiveContainer>
      </div></div>
      <details className="mt-3 text-sm text-ledger-muted"><summary className="cursor-pointer text-ledger-green underline underline-offset-2">Ver totales del período</summary><dl className="mt-3 grid gap-2 sm:grid-cols-2">{measures.map((measure) => <div key={measure.key} className="flex justify-between gap-3"><dt>{measure.label}</dt><dd className="tabular-nums text-ledger-text">{money(days.reduce((sum, day) => sum + day[measure.key], 0))}</dd></div>)}</dl></details>
    </>}
  </article>
}
