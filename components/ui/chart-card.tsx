'use client'

import { Area, Bar, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

type ChartPoint = { name: string; value: number; isActive?: boolean; hasActivity?: boolean }
type ChartCardProps = {
  title: string
  description: string
  data: ChartPoint[]
  variant?: 'bars' | 'donut' | 'ranking' | 'hierarchy'
  itemLabel?: string
  itemLabelPlural?: string
  dataLabel?: string
}

const chartPalette = ['#254b39', '#8a5738', '#6f8461', '#c49b60', '#637b88', '#9b6d6d', '#78816b', '#6e5c76']

function formatCOP(value: number) {
  return value.toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
}

function formatCompact(value: number) {
  return new Intl.NumberFormat('es-CO', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

export default function ChartCard({ title, description, data, variant = 'bars', itemLabel, itemLabelPlural, dataLabel }: ChartCardProps) {
  const total = data.reduce((sum, item) => sum + item.value, 0)
  const isDonut = variant === 'donut'
  const isHierarchy = variant === 'hierarchy'
  const isRanking = variant === 'ranking' || isHierarchy
  const singularLabel = itemLabel ?? (isDonut || isRanking ? 'categoría' : 'día')
  const pluralLabel = itemLabelPlural ?? (isDonut || isRanking ? 'categorías' : 'días')
  const sparseDays = !isDonut && !isRanking && data.length <= 3
  const maximum = Math.max(...data.map((item) => item.value), 0)
  const highestDay = !isDonut && !isRanking ? data.find((item) => item.value === maximum) : undefined
  const average = data.length ? total / data.length : 0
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
            <path d="M52 92c54-8 72-25 124-16s73 19 124 13 76-16 126-8 81 2 130-10" className="context-chart__empty-contour context-chart__empty-contour--fine" />
          </svg>
          <p>{isRanking ? 'Aún no hay gastos confirmados para comparar en este período.' : 'Aún no hay gastos confirmados en este período.'}</p>
          <small>Al registrar y confirmar un gasto, aquí verás su evolución y distribución.</small>
        </div>
      ) : isRanking ? (
        <>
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
          <div className="context-chart__statline"><span>Total confirmado<strong>{formatCOP(total)}</strong></span><span>{pluralLabel} con gasto<strong>{data.length}</strong></span><span>Las tres primeras reúnen<strong>{Math.round(rankedData.slice(0, 3).reduce((sum, item) => sum + item.share, 0))}%</strong></span></div>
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
                <span className="min-w-0 flex-1 truncate text-ledger-text">{item.name}</span>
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
          <div className="context-chart__daily-summary">
            <div><span>Total gastado</span><strong>{formatCOP(total)}</strong></div>
            {highestDay && <div><span>Mayor gasto diario</span><strong>{formatCOP(highestDay.value)}</strong><small>Día {highestDay.name}{data.filter((item) => item.value === maximum).length > 1 ? ' (uno de varios)' : ''}</small></div>}
            {data.length > 3 && <div><span>Promedio por día</span><strong>{formatCOP(average)}</strong></div>}
          </div>
          <p className="context-chart__axis-note">Cada columna muestra el gasto del día; la línea punteada indica el promedio del período.</p>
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
            <div className="context-chart__plot" aria-label="Gastos confirmados por día del período">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data} margin={{ top: 14, right: 12, left: 0, bottom: 6 }}>
                  <defs><linearGradient id="dailyExpenseFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#78906b" stopOpacity={0.28} /><stop offset="100%" stopColor="#78906b" stopOpacity={0.02} /></linearGradient></defs>
                  <CartesianGrid vertical={false} stroke="var(--origin-line)" strokeDasharray="2 5" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
                  <YAxis width={52} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={formatCompact} />
                  <Tooltip formatter={(value) => formatCOP(Number(value))} labelFormatter={(label) => `Día ${String(label)}`} contentStyle={{ borderColor: '#d8d0c2', borderRadius: 10, fontSize: 12 }} />
                  <Area type="monotone" dataKey="value" name="Gasto diario" stroke="#71845c" strokeWidth={2} fill="url(#dailyExpenseFill)" isAnimationActive={false} />
                  <Bar dataKey="value" name="Gasto confirmado" fill="#254b39" fillOpacity={0.48} radius={[3, 3, 0, 0]} maxBarSize={18} isAnimationActive={false} />
                  <Line type="monotone" dataKey="average" name="Promedio diario del período" stroke="#8a5738" strokeWidth={2} strokeDasharray="5 5" dot={false} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
          {!sparseDays && (
            <details className="mt-3 text-sm text-ledger-muted">
              <summary className="cursor-pointer text-ledger-green underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ledger-green">Ver datos del gráfico</summary>
              <dl className="mt-3 space-y-2">
                {data.map((item, index) => <div key={`${item.name}-${index}`} className="flex justify-between gap-4"><dt>Día {item.name}</dt><dd className="tabular-nums text-ledger-text">{formatCOP(item.value)}</dd></div>)}
              </dl>
            </details>
          )}
        </>
      )}
    </article>
  )
}
