'use client'

import { useState } from 'react'
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatMoney } from '@/lib/finance/currency'

type Point = { day: string; value: number | null }

export function PortfolioHistory({ broker, currency, points }: { broker: string; currency: string; points: Point[] }) {
  const [limit, setLimit] = useState(30)
  const series = points.slice(-limit)
  return <figure className="mt-4 min-w-0">
    <figcaption className="flex flex-wrap items-center justify-between gap-2">
      <strong>{broker} · {currency}</strong>
      <select className="input" aria-label={'Cortes de ' + broker + ' en ' + currency} value={limit} onChange={event => setLimit(Number(event.target.value))}>
        {[7, 14, 30].map(count => <option key={count} value={count}>Últimos {count} cortes</option>)}
      </select>
    </figcaption>
    <p className="my-2 text-sm text-ledger-muted">Valor por corte, incluidos aportes y retiros. Los cortes incompletos quedan en blanco.</p>
    <div className="h-44">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={series} margin={{ left: 22, right: 22, top: 12 }}>
          <XAxis dataKey="day" tickFormatter={day => String(day).slice(5)} minTickGap={24} fontSize={12} />
          <YAxis hide domain={['auto','auto']} />
          <Tooltip formatter={value => [formatMoney(Number(value),currency), 'Valor']} />
          <Line dataKey="value" stroke="#315440" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
    <details><summary className="cursor-pointer text-sm">Ver cifras por fecha</summary>
      {series.map(point => <p key={point.day}>{point.day} · {point.value === null ? 'Sin valoración completa' : formatMoney(point.value,currency)}</p>)}
    </details>
  </figure>
}
