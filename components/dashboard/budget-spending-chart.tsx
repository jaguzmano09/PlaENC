'use client'

import { useId, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export type BudgetSpendingCategory = {
  id: string
  name: string
  budget: number | null
  spent: number
  available: number | null
  destinations: { id: string; name: string; spent: number; available: number | null }[]
}

const palette = ['#4c6636', '#8a5738', '#6f8461', '#a47838', '#637b88', '#9b6d6d', '#78816b', '#6e5c76']
const money = (value: number) => value.toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
const compact = (value: number) => new Intl.NumberFormat('es-CO', { notation: 'compact', maximumFractionDigits: 1 }).format(value)

export default function BudgetSpendingChart({ categories }: { categories: BudgetSpendingCategory[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const detailId = useId()
  const selected = categories.find((category) => category.id === selectedId) ?? categories[0]
  const total = categories.reduce((sum, category) => sum + category.spent, 0)
  const slices = categories.filter((category) => category.spent > 0)
  const color = (id: string) => palette[Math.max(0, categories.findIndex((category) => category.id === id)) % palette.length]

  return <article className="budget-spending">
    <h3 className="text-base font-semibold text-ledger-text">Del presupuesto al gasto</h3>
    <p className="mt-1 text-sm text-ledger-muted">Compara lo presupuestado con lo gastado y elige una categoría para ver de dónde salió el dinero. Solo COP.</p>
    {!selected ? <p className="py-8 text-sm text-ledger-muted">Aún no hay presupuestos ni gastos en cuentas o bolsillos para este período.</p> : <>
      <div className="budget-spending__legend"><span><i />Presupuesto del período</span><span><i />Gasto confirmado</span></div>
      <div style={{ height: Math.max(180, categories.length * 56), width: '100%' }} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={categories} layout="vertical" margin={{ top: 8, right: 20, bottom: 8, left: 0 }}>
            <CartesianGrid horizontal={false} stroke="var(--origin-line)" strokeDasharray="2 5" />
            <XAxis type="number" tickFormatter={compact} tick={{ fontSize: 11 }} />
            <YAxis type="category" dataKey="name" width={105} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
            <Tooltip formatter={(value, name) => [money(Number(value)), name]} contentStyle={{ background: '#fffdf7', color: '#263a2c', borderRadius: 10, fontSize: 12 }} wrapperStyle={{ zIndex: 5 }} />
            <Bar dataKey="budget" name="Presupuesto" fill="#a47838" radius={[0, 3, 3, 0]} maxBarSize={12} isAnimationActive={false} />
            <Bar dataKey="spent" name="Gasto confirmado" fill="#4c6636" radius={[0, 3, 3, 0]} maxBarSize={12} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="budget-spending__explorer">
        <div>
          {total > 0 ? <div className="budget-spending__pie" aria-label="Distribución del gasto; selecciona una categoría en el listado para consultar sus datos">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart accessibilityLayer={false}>
                <Pie data={slices} dataKey="spent" nameKey="name" innerRadius="58%" outerRadius="86%" paddingAngle={2} isAnimationActive={false} onClick={(_, index) => setSelectedId(slices[index].id)}>
                  {slices.map((category) => <Cell key={category.id} fill={color(category.id)} stroke={selected.id === category.id ? '#263a2c' : '#fffdf7'} strokeWidth={selected.id === category.id ? 4 : 2} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="budget-spending__pie-total"><span>Gasto total</span><strong>{money(total)}</strong></div>
          </div> : <p className="py-6 text-sm text-ledger-muted">Hay presupuesto, pero aún no hay gastos confirmados para distribuir.</p>}
          <p className="text-sm text-ledger-muted">Selecciona una categoría</p>
          <a href={`#${detailId}`} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-ledger-green underline underline-offset-4">Ver detalle de {selected.name}</a>
          <ul className="budget-spending__choices">
            {categories.map((category) => <li key={category.id}><button type="button" aria-pressed={selected.id === category.id} aria-controls={detailId} onClick={() => setSelectedId(category.id)}><span><i style={{ background: color(category.id) }} />{category.name}</span><span>{money(category.spent)} · {total > 0 ? (category.spent / total * 100).toFixed(1) : '0'}%</span></button></li>)}
          </ul>
        </div>
        <section id={detailId} className="budget-spending__detail" aria-label="Detalle de la categoría seleccionada">
          <div aria-live="polite" aria-atomic="true">
            <h4>{selected.name}</h4>
            <p className="mt-1 text-sm text-ledger-muted">{total > 0 ? (selected.spent / total * 100).toFixed(1) : '0'}% del gasto mostrado</p>
            <dl className="budget-spending__metrics">
              <div><dt>Presupuesto del período</dt><dd>{selected.budget === null ? 'Sin presupuesto' : money(selected.budget)}</dd></div>
              <div><dt>Gasto confirmado</dt><dd>{money(selected.spent)}</dd></div>
              <div><dt>Disponible actual del período</dt><dd>{selected.available === null ? 'Sin presupuesto' : money(selected.available)}</dd></div>
            </dl>
            {selected.budget !== null && selected.spent > selected.budget && <p className="budget-spending__warning">El gasto supera el presupuesto por {money(selected.spent - selected.budget)}.</p>}
          </div>
          <h5 className="mt-5 font-semibold">Cuentas y bolsillos de esta categoría</h5>
          <ul className="budget-spending__sources">{selected.destinations.map((destination) => <li key={destination.id}><strong>{destination.name}</strong><span>Gastado: {money(destination.spent)}</span><span>Disponible: {destination.available === null ? 'Sin presupuesto' : money(destination.available)}</span></li>)}</ul>
          <p className="mt-4 text-xs leading-5 text-ledger-muted">La agrupación usa la categoría asignada a cada cuenta o bolsillo, igual que tus presupuestos. El disponible también incluye transferencias, ajustes de ahorro y rendimiento estimado; no siempre es presupuesto menos gasto.</p>
        </section>
      </div>
      <details className="context-chart__data"><summary>Ver todos los valores de presupuesto y gasto</summary><dl>{categories.map((category) => <div key={category.id} className="budget-spending__data-row"><dt>{category.name}</dt><dd>Presupuesto: {category.budget === null ? 'Sin presupuesto' : money(category.budget)} · Gasto: {money(category.spent)}</dd></div>)}</dl></details>
    </>}
  </article>
}
