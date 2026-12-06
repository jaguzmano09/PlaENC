'use client'

import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

type ChartPoint = { name: string; value: number }
type ChartCardProps = {
  title: string
  description: string
  data: ChartPoint[]
  variant?: 'bars' | 'donut' | 'ranking' | 'hierarchy'
  itemLabel?: string
  itemLabelPlural?: string
  dataLabel?: string
}

const categoryColors = ['var(--origin-pine)', 'var(--origin-roast)', '#52776d', '#9a5847', '#59657d', '#81945d', '#9a6d7a', '#53645b']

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
  const rankingRow = (item: ChartPoint, index: number) => (
    <li key={`${item.name}-${index}`} className="context-ranking__row">
      <div><span>{item.name}</span><strong>{formatCOP(item.value)}</strong></div>
      <div><span className="context-ranking__track" aria-hidden="true"><span style={{ width: `${total > 0 ? Math.max(0, item.value / total * 100) : 0}%` }} /></span><small>{total > 0 ? (item.value / total * 100).toFixed(0) : 0}%</small></div>
    </li>
  )

  return (
    <article className={`context-chart ${variant === 'ranking' ? 'context-chart--ranking' : ''} ${isHierarchy ? 'context-chart--hierarchy' : ''}`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-ledger-text">{title}</h3>
          <p className="mt-1 text-sm text-ledger-muted">{description}</p>
        </div>
        {data.length > 0 && <span className="shrink-0 rounded-full bg-ledger-paper px-3 py-1 text-xs font-medium tabular-nums text-ledger-text">{data.length} {data.length === 1 ? singularLabel : pluralLabel}</span>}
      </div>
      {data.length === 0 ? (
        <p className="context-chart__empty">No hay gastos confirmados en este período. Los gráficos aparecerán cuando registres tu primer gasto.</p>
      ) : isRanking ? (
        <>
          <ol className="context-ranking" aria-label={dataLabel ?? 'Gastos confirmados por categoría'}>{data.slice(0, 6).map(rankingRow)}</ol>
          {data.length > 6 && <details className="context-chart__data"><summary>{dataLabel ? `Ver los ${data.length - 6} ${pluralLabel} restantes` : `Ver las ${data.length - 6} categorías restantes`}</summary><ol className="context-ranking" start={7}>{data.slice(6).map((item, index) => rankingRow(item, index + 6))}</ol></details>}
          <p className="context-helper mt-4">Total en {dataLabel ? 'estos destinos' : 'estas categorías'}: <strong>{formatCOP(total)}</strong></p>
        </>
      ) : isDonut ? (
        <>
          <div className="relative mx-auto mt-4 h-56 max-w-sm" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="88%" paddingAngle={2} stroke="#fff" strokeWidth={3} isAnimationActive={false}>
                  {data.map((item, index) => <Cell key={`${item.name}-${index}`} fill={categoryColors[index % categoryColors.length]} />)}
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
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: categoryColors[index % categoryColors.length] }} aria-hidden="true" />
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
          </div>
          <p className="context-chart__axis-note">Se muestran solo los días con gastos confirmados.</p>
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
            <div className="mt-5 h-64" aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 4 }}>
                  <CartesianGrid vertical={false} stroke="var(--origin-line)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
                  <YAxis width={52} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={formatCompact} />
                  <Tooltip formatter={(value) => formatCOP(Number(value))} labelFormatter={(label) => `Día ${String(label)}`} />
                  <Bar dataKey="value" name="Gastos" fill="var(--origin-pine)" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false} />
                </BarChart>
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
