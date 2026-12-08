'use client'

import { useState } from 'react'
import { Bar, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatMoney } from '@/lib/finance/currency'

type ChartPoint = { name: string; value: number; isActive?: boolean; hasActivity?: boolean }
type ChartCardProps = {
  title: string
  description: string
  data: ChartPoint[]
  variant?: 'bars' | 'donut' | 'ranking' | 'hierarchy'
  itemLabel?: string
  itemLabelPlural?: string
  dataLabel?: string
  currencySeries?: { currency: string; color: string; data: { name: string; value: number; average: number }[] }[]
}

const chartPalette = ['#4c6636', '#8a5738', '#6f8461', '#c49b60', '#637b88', '#9b6d6d', '#78816b', '#6e5c76']

function formatCOP(value: number) {
  return value.toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
}

function formatCurrency(value: number, currency: string) {
  return formatMoney(value, currency)
}

function formatCompact(value: number) {
  return new Intl.NumberFormat('es-CO', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

export default function ChartCard({ title, description, data, variant = 'bars', itemLabel, itemLabelPlural, dataLabel, currencySeries = [] }: ChartCardProps) {
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const total = data.reduce((sum, item) => sum + item.value, 0)
  const isDonut = variant === 'donut'
  const isHierarchy = variant === 'hierarchy'
  const isRanking = variant === 'ranking' || isHierarchy
  const singularLabel = itemLabel ?? (isDonut || isRanking ? 'categoría' : 'día')
  const pluralLabel = itemLabelPlural ?? (isDonut || isRanking ? 'categorías' : 'días')
  const sparseDays = !isDonut && !isRanking && data.length <= 3
  const maximum = Math.max(...data.map((item) => item.value), 0)
  const daysWithSpending = currencySeries.flatMap((series) => series.data.filter((item) => item.value > 0).map((item) => item.name))
  const mostRecentDayWithSpending = daysWithSpending.sort().at(-1)
  const effectiveSelectedDay = selectedDay && data.some((item) => item.name === selectedDay)
    ? selectedDay
    : mostRecentDayWithSpending ?? data.at(-1)?.name ?? ''
  const selectedDayValues = currencySeries.length
    ? currencySeries.map((series) => ({ currency: series.currency, value: series.data.find((item) => item.name === effectiveSelectedDay)?.value ?? 0, color: series.color }))
    : [{ currency: 'COP', value: data.find((item) => item.name === effectiveSelectedDay)?.value ?? 0, color: '#4c6636' }]
  const selectedDayHasSpending = selectedDayValues.some((item) => item.value > 0)
  const rankedData = data.map((item) => {
    return { ...item, share: total > 0 ? item.value / total * 100 : 0 }
  })
  const rankingRow = (item: ChartPoint, index: number) => (
    <li key={`${item.name}-${index}`} className="context-ranking__row">
      <div><span>{item.name}</span><strong>{formatCOP(item.value)}</strong></div>
      <div><span className="context-ranking__track" aria-hidden="true"><span style={{ width: `${total > 0 ? Math.max(0, item.value / total * 100) : 0}%` }} /></span><small>{total > 0 ? (item.value / total * 100).toFixed(0) : 0}%</small></div>
    </li>
  )

  return (
    <article className={`context-chart context-chart--${variant}`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-ledger-text">{title}</h3>
          <p className="mt-1 text-sm text-ledger-muted">{description}</p>
        </div>
        {data.length > 0 && <span className="shrink-0 rounded-full bg-ledger-paper px-3 py-1 text-xs font-medium tabular-nums text-ledger-text">{data.length} {data.length === 1 ? singularLabel : pluralLabel}</span>}
      </div>
      {data.length === 0 ? (
        <div className="context-chart__empty-state">
          <svg viewBox="0 0 640 132" role="img" aria-label="Eje temporal sin gastos confirmados" className="context-chart__empty-plot">
            <path d="M32 16v88h576M32 76h576M32 46h576" />
          </svg>
          <p>{isRanking ? 'Aún no hay gastos confirmados para comparar en este período.' : 'Aún no hay gastos confirmados en este período.'}</p>
          <small>Al registrar y confirmar un gasto, aquí verás su evolución y distribución.</small>
        </div>
      ) : isRanking ? (
        <>
          <p className="context-chart__reading"><strong>{rankedData[0].name}</strong> representa el <strong>{rankedData[0].share.toFixed(0)}%</strong> del gasto mostrado. Cada porcentaje indica cuánto aporta al total.</p>
          <div className="context-chart__distribution" role="img" aria-label={`${dataLabel ?? 'Distribución de gastos'}: ${data.length} ${pluralLabel}, total ${formatCOP(total)}`}>
            {rankedData.map((item, index) => <span key={`${item.name}-${index}`} title={`${item.name}: ${formatCOP(item.value)} (${item.share.toFixed(1)}%)`} style={{ width: `${item.share}%`, background: chartPalette[index % chartPalette.length] }} />)}
          </div>
          <ol className="context-ranking" aria-label={dataLabel ?? 'Gastos confirmados por categoría'}>{rankedData.slice(0, 6).map((item, index) => (
            <li key={`${item.name}-${index}`} className="context-ranking__row">
              <div><span className="context-ranking__name"><i style={{ background: chartPalette[index % chartPalette.length] }} />{item.name}{isHierarchy && item.isActive && item.hasActivity && <em>Activo este mes</em>}</span><strong>{formatCOP(item.value)}</strong></div>
              <div><span className="context-ranking__track" aria-hidden="true"><span style={{ width: `${item.share}%`, background: chartPalette[index % chartPalette.length] }} /></span><small>{item.share.toFixed(0)}%</small></div>
            </li>
          ))}</ol>
          {rankedData.length > 6 && <details className="context-chart__data"><summary>Ver los {rankedData.length - 6} {pluralLabel} restantes</summary><ol className="context-ranking" start={7}>{rankedData.slice(6).map((item, index) => rankingRow(item, index + 6))}</ol></details>}
          <div className="context-chart__statline"><span>Total confirmado<strong>{formatCOP(total)}</strong></span><span>{pluralLabel} con gasto<strong>{data.length}</strong></span><span>Los primeros tres reúnen<strong>{Math.round(rankedData.slice(0, 3).reduce((sum, item) => sum + item.share, 0))}%</strong></span></div>
        </>
      ) : isDonut ? (
        <>
          <div className="relative mx-auto mt-4 h-56 max-w-sm" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="88%" paddingAngle={2} stroke="#fff" strokeWidth={3} isAnimationActive={false}>
                  {data.map((item, index) => <Cell key={`${item.name}-${index}`} fill={chartPalette[index % chartPalette.length]} />)}
                </Pie>
                <Tooltip formatter={(value) => formatCOP(Number(value))} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xs text-ledger-muted">Total gastado</span>
              <span className="mt-1 max-w-[75%] truncate text-center text-lg font-semibold tabular-nums text-ledger-text">{formatCOP(total)}</span>
            </div>
          </div>
          <ul className="mt-3 space-y-2" aria-label="Gastos por categoría">
            {data.map((item, index) => (
              <li key={`${item.name}-${index}`} className="flex items-center gap-3 text-sm">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: chartPalette[index % chartPalette.length] }} aria-hidden="true" />
                <span className="min-w-0 flex-1 break-words text-ledger-text">{item.name}</span>
                <span className="shrink-0 tabular-nums text-ledger-muted">{total > 0 ? `${(item.value / total * 100).toFixed(0)}%` : '0%'}</span>
                <span className="shrink-0 tabular-nums font-medium text-ledger-text">{formatCOP(item.value)}</span>
              </li>
            ))}
          </ul>
          <details className="mt-4 text-sm text-ledger-muted">
            <summary className="cursor-pointer text-ledger-green underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ledger-green">Ver datos del gráfico</summary>
            <dl className="mt-3 space-y-2">
              {data.map((item, index) => <div key={`${item.name}-${index}`} className="flex justify-between gap-4"><dt>{item.name}</dt><dd className="tabular-nums text-ledger-text">{formatCOP(item.value)}</dd></div>)}
            </dl>
          </details>
        </>
      ) : (
        <>
          <div className="context-chart__daily-summary" aria-live="polite">
            <div>
              <label htmlFor="chart-selected-day" className="block text-xs text-ledger-muted">Consulta los gastos de un día</label>
              <select id="chart-selected-day" className="input mt-1 min-h-10 w-full max-w-36" value={effectiveSelectedDay} onChange={(event) => setSelectedDay(event.target.value)}>
                {data.map((item) => <option key={item.name} value={item.name}>Día {item.name}</option>)}
              </select>
            </div>
            {selectedDayHasSpending ? <dl className="space-y-2">{selectedDayValues.map((item) => <div key={item.currency} className="flex items-center justify-between gap-2 border-b border-ledger-line/60 pb-2 last:border-0 last:pb-0"><dt className="flex items-center gap-2 text-xs text-ledger-muted"><i aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: item.color }} />{item.currency}</dt><dd className="text-right text-sm font-semibold tabular-nums text-ledger-text">{formatCurrency(item.value, item.currency)}</dd></div>)}</dl> : <p className="col-span-full rounded-lg border border-ledger-line bg-ledger-paper/50 px-3 py-2 text-sm text-ledger-muted">Sin gastos confirmados este día. Elige otra fecha para consultar los movimientos del período.</p>}
          </div>
          {!sparseDays && (currencySeries.length > 1 ? <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-ledger-muted" aria-label="Leyenda del gráfico">{currencySeries.map((series) => <span key={series.currency} className="inline-flex items-center gap-2"><i aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: series.color }} />{series.currency}</span>)}</div> : <div className="context-chart__legend" aria-label="Leyenda del gráfico"><span><i aria-hidden="true" />Gasto del día</span><span><i aria-hidden="true" />Promedio del período</span></div>)}
          {!sparseDays && <p className="context-chart__mobile-hint">Desliza el gráfico para ver todos los días. También puedes elegir una fecha arriba.</p>}
          <p className="context-chart__axis-note">{currencySeries.length ? 'Cada moneda usa su propia escala. Compara días dentro de una misma moneda; no compares la altura entre monedas.' : 'Montos en COP. Consulta cada día para ver el valor exacto; cero indica que no hay gasto confirmado.'}</p>
          {sparseDays ? (
            <div className="mt-5">
              <p className="text-sm text-ledger-muted">
                {data.length === 1
                  ? 'Un día tuvo gastos confirmados en este periodo.'
                  : 'Pocos días tuvieron gastos confirmados en este periodo.'}
              </p>
              <dl className="mt-3 divide-y divide-ledger-line border-y border-ledger-line">
                {data.map((item, index) => (
                  <div key={`${item.name}-${index}`} className="flex items-center justify-between gap-4 py-3 text-sm">
                    <dt className="context-day"><span>Día {item.name}</span><span className="context-day__track" aria-hidden="true"><span style={{ width: `${maximum > 0 ? item.value / maximum * 100 : 0}%` }} /></span></dt>
                    <dd className="shrink-0 tabular-nums font-medium text-ledger-text">{formatCOP(item.value)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : (
            <div className="context-chart__plot-scroll" role="region" aria-label="Gastos confirmados por día del período; desliza horizontalmente para ver todos los días" tabIndex={0}><div className="context-chart__plot">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data} margin={{ top: 14, right: 12, left: 0, bottom: 6 }} onClick={(state) => { if (state?.activeLabel) setSelectedDay(String(state.activeLabel)) }}>
                  <CartesianGrid vertical={false} stroke="var(--origin-line)" strokeDasharray="2 5" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
                  {currencySeries.length > 1 ? currencySeries.map((series, index) => <YAxis key={series.currency} yAxisId={series.currency} orientation={index === 0 ? 'left' : 'right'} width={index === 0 ? 52 : 48} tick={{ fontSize: 10, fill: series.color }} tickLine={false} axisLine={false} tickFormatter={formatCompact} domain={[0, (maximum: number) => maximum * 1.15]} />) : <YAxis width={52} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={formatCompact} />}
                  <Tooltip formatter={(value, name) => { const currency = currencySeries.find((series) => name === series.currency)?.currency; return [formatCurrency(Number(value), currency ?? 'COP'), `Gasto · ${String(name)}`] }} labelFormatter={(label) => `Día ${String(label)}`} contentStyle={{ borderColor: '#d8d0c2', borderRadius: 10, fontSize: 12 }} />
                  {effectiveSelectedDay && <ReferenceLine x={effectiveSelectedDay} stroke="#8a5738" strokeDasharray="3 4" strokeWidth={1.5} />}
                  {currencySeries.length ? currencySeries.map((series) => <Bar key={series.currency} yAxisId={currencySeries.length > 1 ? series.currency : undefined} dataKey={(point) => series.data.find((item) => item.name === point.name)?.value ?? 0} name={series.currency} fill={series.color} radius={[3, 3, 0, 0]} maxBarSize={18} isAnimationActive={false} />) : <Bar dataKey="value" name="Gasto confirmado" fill="rgb(var(--moss))" radius={[3, 3, 0, 0]} maxBarSize={18} isAnimationActive={false} />}
                  {currencySeries.length <= 1 && <Line type="monotone" dataKey="average" name="Promedio diario del período" stroke="#8a5738" strokeWidth={2} strokeDasharray="5 5" dot={false} isAnimationActive={false} />}
                </ComposedChart>
              </ResponsiveContainer>
            </div></div>
          )}
          {currencySeries.length > 0 && <ul className="mt-3 grid gap-2 sm:grid-cols-2" aria-label="Totales y promedio diario por moneda">{currencySeries.map((series) => <li key={series.currency} className="flex items-center justify-between gap-3 rounded-lg border border-ledger-line/70 bg-white/70 px-3 py-2 text-sm"><span className="flex items-center gap-2"><i aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: series.color }} /><span><span className="block">Total del período · {series.currency}</span><span className="block text-xs text-ledger-muted">Promedio diario del período</span></span></span><strong className="text-right tabular-nums">{formatCurrency(series.data.reduce((sum, item) => sum + item.value, 0), series.currency)}<span className="block text-xs font-normal text-ledger-muted">{formatCurrency(series.data.reduce((sum, item) => sum + item.value, 0) / Math.max(series.data.length, 1), series.currency)}</span></strong></li>)}</ul>}
          {!sparseDays && (
            <details className="mt-3 text-sm text-ledger-muted">
              <summary className="cursor-pointer text-ledger-green underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ledger-green">Ver datos del gráfico</summary>
              <dl className="mt-3 space-y-2">
              {currencySeries.length > 1 ? currencySeries.flatMap((series) => series.data.filter((item) => item.value > 0).map((item) => <div key={`${series.currency}-${item.name}`} className="flex justify-between gap-4"><dt>Día {item.name} · {series.currency}</dt><dd className="tabular-nums text-ledger-text">{formatCurrency(item.value, series.currency)}</dd></div>)) : data.map((item, index) => <div key={`${item.name}-${index}`} className="flex justify-between gap-4"><dt>Día {item.name}</dt><dd className="tabular-nums text-ledger-text">{formatCOP(item.value)}</dd></div>)}
              </dl>
            </details>
          )}
        </>
      )}
    </article>
  )
}
