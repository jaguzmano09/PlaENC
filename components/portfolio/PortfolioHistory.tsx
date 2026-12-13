'use client'

import { useState } from 'react'
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatMoney } from '@/lib/finance/currency'

type Point = { day: string; value: number | null }

export function PortfolioHistory({ broker, currency, points, instruments }: { instruments: { id: string; name: string; points: Point[] }[]; broker: string; currency: string; points: Point[] }) {
  const [limit, setLimit] = useState(30)
  const [instrument, setInstrument] = useState('')
  const selected = instruments.find(item => item.id === instrument)
  const series = (selected?.points ?? points).slice(-limit)
  const first = series[0]
  const last = series[series.length - 1]
  const change = selected && first.value !== null && first.value > 0 && last.value !== null && first.day !== last.day
    ? (last.value / first.value - 1) * 100 : null
  const label = selected ? 'Precio por unidad' : 'Valor del portafolio'
  return <figure className="mt-4 min-w-0">
    <figcaption className="flex flex-wrap items-center justify-between gap-2">
      <strong>{broker} · {currency}</strong>
      {instruments.length > 0 && <label className="min-w-0 max-w-full text-sm">Ver evolución de
        <select className="input block w-full max-w-full sm:max-w-72" value={selected?.id ?? ''} onChange={event => setInstrument(event.target.value)}>
          <option value="">Portafolio completo · {currency}</option>
          {instruments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>}
      <select className="input" aria-label={'Cortes de ' + broker + ' en ' + currency} value={limit} onChange={event => setLimit(Number(event.target.value))}>
        {[7, 14, 30].map(count => <option key={count} value={count}>Últimos {count} cortes</option>)}
      </select>
    </figcaption>
    <div className="my-3 text-sm" role="status">
      <p className="text-ledger-muted">{first.day} → {last.day} · {label}</p>
      <strong className="text-xl tabular-nums">{last.value === null ? 'Último corte sin dato' : formatMoney(last.value, currency)}</strong>
      {change !== null && <span className="ml-2 font-semibold">{change > 0 ? '+' : ''}{change.toLocaleString('es-CO',{maximumFractionDigits:2})} %</span>}
      <p className="text-ledger-muted">{selected
        ? change === null ? 'Falta precio en uno de los extremos del período. Prueba con otro intervalo.' : 'Cambio de precio entre ambos cortes. No incluye dividendos, comisiones ni cambios de cantidad.'
        : 'El valor incluye aportes y retiros. Los cortes incompletos quedan en blanco.'}</p>
    </div>
    <div className="h-44">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={series} margin={{ left: 22, right: 22, top: 12 }}>
          <XAxis dataKey="day" tickFormatter={day => String(day).slice(5)} minTickGap={24} fontSize={12} />
          <YAxis hide domain={['auto','auto']} />
          <Tooltip formatter={value => [formatMoney(Number(value),currency), label]} />
          <Line dataKey="value" stroke="#315440" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
    <details><summary className="cursor-pointer text-sm">Ver cifras por fecha</summary>
      {series.map(point => <p key={point.day}>{point.day} · {point.value === null ? 'Sin dato' : formatMoney(point.value,currency)}</p>)}
    </details>
  </figure>
}
