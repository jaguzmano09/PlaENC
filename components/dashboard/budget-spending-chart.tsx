'use client'

import { useEffect, useId, useState } from 'react'
import Link from 'next/link'
import { formatMoney } from '@/lib/finance/currency'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export type BudgetSpendingCategory = {
  id: string
  name: string
  budget: number | null
  spendable: number | null
  spent: number
  available: number | null
  alertThreshold?: number | null
  adjustments?: { assigned: number; rollover: number; savingsNet: number; transfers: number; yieldAmount: number }
  destinations: { id: string; name: string; accountName: string; accountId: string; isPocket: boolean; isActive: boolean }[]
}

export type BudgetSpendingCurrency = { currency: string; categories: BudgetSpendingCategory[] }

const palette = ['#4c6636', '#8a5738', '#6f8461', '#a47838', '#637b88', '#9b6d6d', '#78816b', '#6e5c76']
const compact = (value: number) => new Intl.NumberFormat('es-CO', { notation: 'compact', maximumFractionDigits: 1 }).format(value)

export default function BudgetSpendingChart({ currencies, period, initialCurrency = 'COP' }: { currencies: BudgetSpendingCurrency[]; period: string; initialCurrency?: string }) {
  const [chosenCurrency, setChosenCurrency] = useState(initialCurrency)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  useEffect(() => {
    const selectCurrency = (event: Event) => {
      const currency = (event as CustomEvent<unknown>).detail
      if (typeof currency === 'string' && currencies.some((group) => group.currency === currency)) {
        setChosenCurrency(currency)
        setSelectedId(null)
      }
    }
    window.addEventListener('dashboard:select-chart-currency', selectCurrency)
    return () => window.removeEventListener('dashboard:select-chart-currency', selectCurrency)
  }, [currencies])
  const detailId = useId()
  const active = currencies.find((group) => group.currency === chosenCurrency) ?? currencies[0]
  const categories = active?.categories ?? []
  const currency = active?.currency ?? 'COP'
  const money = (value: number) => formatMoney(value, currency)
  const selected = categories.find((category) => category.id === selectedId) ?? categories[0]
  const total = categories.reduce((sum, category) => sum + category.spent, 0)
  const slices = categories.filter((category) => category.spent > 0)
  const singleCategory = slices.length === 1 ? slices[0] : null
  const singlePercent = singleCategory?.spendable && singleCategory.spendable > 0 ? singleCategory.spent / singleCategory.spendable * 100 : null
  const color = (id: string) => palette[Math.max(0, categories.findIndex((category) => category.id === id)) % palette.length]
  const spentPercent = selected && selected.spendable !== null && selected.spendable > 0 ? selected.spent / selected.spendable * 100 : null
  const alertThreshold = selected?.alertThreshold ?? 80
  const destinationAnchor = (destination: BudgetSpendingCategory['destinations'][number]) => currency === 'COP'
    ? destination.isPocket ? `destino-${destination.id}` : `cuenta-${destination.accountId}`
    : destination.isPocket ? `destino-extranjero-${destination.id}` : `cuenta-extranjera-${destination.accountId}`
  const revealAccount = (anchor: string) => {
    const target = document.getElementById(anchor)
    if (!target) return
    if (target instanceof HTMLDetailsElement) target.open = true
    let parent = target.parentElement
    while (parent) {
      if (parent instanceof HTMLDetailsElement) parent.open = true
      parent = parent.parentElement
    }
    requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }))
  }

  return <article id="budget-spending-chart" className="budget-spending">
    <div className="budget-spending__heading"><div><h3 className="text-base font-semibold text-ledger-text">Del presupuesto al gasto</h3><p className="mt-1 text-sm text-ledger-muted">Compara tus categorías y elige una para conocer sus destinos y el disponible.</p></div><span className="budget-spending__unit">{currency} · Período seleccionado</span></div>
    {currencies.length > 1 && <div className="budget-spending__currencies" role="group" aria-label="Moneda del presupuesto">{currencies.map((group) => <button type="button" key={group.currency} aria-pressed={currency === group.currency} onClick={() => { setChosenCurrency(group.currency); setSelectedId(null) }}><strong><i aria-hidden="true" style={{ backgroundColor: group.currency === 'COP' ? '#4c6636' : group.currency === 'USD' ? '#8a5738' : group.currency === 'USDC' ? '#637b88' : '#a47838' }} />{group.currency}</strong><span>Recursos del período {formatMoney(group.categories.reduce((sum, item) => sum + (item.spendable ?? 0), 0), group.currency)}</span><span>Gasto {formatMoney(group.categories.reduce((sum, item) => sum + item.spent, 0), group.currency)}</span></button>)}</div>}
    <p className="budget-spending__currency-note">Cada moneda conserva su unidad original. Los recursos incluyen lo asignado, el sobrante anterior y ajustes como transferencias y rendimiento. Las comparaciones usan solo {currency}.</p>
    <details className="context-chart__data budget-glossary"><summary>Glosario: entiende tus cifras</summary><dl>
      <div><dt>Categoría</dt><dd>Organiza el dinero según su propósito, como mercado o servicios.</dd></div>
      <div><dt>Presupuesto asignado</dt><dd>Dinero que asignaste a una categoría durante el período.</dd></div>
      <div><dt>Sobrante anterior</dt><dd>Disponible del período anterior que pasa al período actual.</dd></div>
      <div><dt>Recursos del período</dt><dd>Dinero asignado a esta categoría, más el sobrante anterior y ajustes como transferencias y rendimiento.</dd></div>
      <div><dt>Gasto confirmado</dt><dd>Gastos registrados y confirmados en el período.</dd></div>
      <div><dt>Disponible actual</dt><dd>Dinero que queda en la categoría considerando sus cuentas y bolsillos asociados.</dd></div>
      <div><dt>Transferencia</dt><dd>Movimiento de dinero entre tus cuentas o bolsillos; no es un gasto de consumo.</dd></div>
      <div><dt>Rendimiento estimado</dt><dd>Ganancia calculada a partir de la tasa de la cuenta o bolsillo; puede diferir del valor real.</dd></div>
    </dl></details>
    {!selected ? <div id="budget-spending-plot" data-chart-plot className="py-8 text-sm text-ledger-muted"><p>Aún no hay presupuestos ni gastos en cuentas o bolsillos en {currency} para este período.</p><Link className="mt-3 inline-flex min-h-11 items-center font-semibold text-ledger-green underline underline-offset-4" href="/transacciones/nueva">Registrar movimiento</Link></div> : <>
      <div id="budget-spending-plot" data-chart-plot className="budget-spending__legend"><span><i />Recursos del período</span><span><i />Gasto confirmado</span></div>
      <div style={{ height: Math.max(180, categories.length * 56), width: '100%' }} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={categories} layout="vertical" margin={{ top: 8, right: 20, bottom: 8, left: 0 }}>
            <CartesianGrid horizontal={false} stroke="var(--origin-line)" strokeDasharray="2 5" />
            <XAxis type="number" tickFormatter={compact} tick={{ fontSize: 11 }} />
            <YAxis type="category" dataKey="name" width={105} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
            <Tooltip formatter={(value, name) => [money(Number(value)), name]} contentStyle={{ background: '#fffdf7', color: '#263a2c', borderRadius: 10, fontSize: 12 }} wrapperStyle={{ zIndex: 5 }} />
            <Bar dataKey="spendable" name="Recursos del período" fill="#a47838" radius={[0, 3, 3, 0]} maxBarSize={12} isAnimationActive={false} />
            <Bar dataKey="spent" name="Gasto confirmado" fill="#4c6636" radius={[0, 3, 3, 0]} maxBarSize={12} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="budget-spending__explorer">
        <div>
          {singleCategory ? <div className="budget-spending__single" role="img" aria-label={`${singleCategory.name}: ${money(singleCategory.spent)} gastados y ${singleCategory.available === null ? 'sin disponible calculado' : `${money(singleCategory.available)} disponibles`}`}>
            <p className="budget-spending__single-heading">Así va {singleCategory.name}</p>
            <div className="budget-spending__single-ring" style={{ background: singlePercent === null ? 'var(--origin-line)' : `conic-gradient(var(--origin-pine) ${Math.max(0, Math.min(100, singlePercent))}%, var(--origin-line) 0)` }}><span><strong>{singlePercent === null ? '—' : `${singlePercent.toFixed(0)}%`}</strong><small>gastado</small></span></div>
            <dl className="budget-spending__single-values"><div><dt>Gastado</dt><dd>{money(singleCategory.spent)}</dd></div><div><dt>{(singleCategory.available ?? 0) < 0 ? 'Por cubrir' : 'Disponible'}</dt><dd>{singleCategory.available === null ? '—' : money(Math.abs(singleCategory.available))}</dd></div></dl>
            {singlePercent === null && <p className="mt-2 text-xs text-ledger-muted">Sin recursos calculados para comparar este gasto.</p>}
          </div> : total > 0 ? <div className="budget-spending__pie" aria-label={`Distribución del gasto en ${currency}; selecciona una categoría en el listado para consultar sus datos`}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart accessibilityLayer={false}>
                <Pie data={slices} dataKey="spent" nameKey="name" innerRadius="58%" outerRadius="86%" paddingAngle={2} isAnimationActive={false} onClick={(_, index) => setSelectedId(slices[index].id)}>
                  {slices.map((category) => <Cell key={category.id} fill={color(category.id)} stroke={selected.id === category.id ? '#263a2c' : '#fffdf7'} strokeWidth={selected.id === category.id ? 4 : 2} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="budget-spending__pie-total"><span>Gasto total · {currency}</span><strong>{money(total)}</strong></div>
          </div> : <p className="py-6 text-sm text-ledger-muted">Hay presupuesto, pero aún no hay gastos confirmados para distribuir en {currency}.</p>}
          <p className="text-sm text-ledger-muted">{categories.length === 1 ? 'Detalle de la categoría' : 'Selecciona una categoría'}</p>
          <a href={`#${detailId}`} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-ledger-green underline underline-offset-4">Ver detalle de {selected.name}</a>
          <ul className="budget-spending__choices">
            {categories.map((category) => <li key={category.id}><button type="button" aria-pressed={selected.id === category.id} aria-controls={detailId} onClick={() => setSelectedId(category.id)}><span><i style={{ background: color(category.id) }} />{category.name}</span><span>{money(category.spent)}{slices.length > 1 ? ` · ${total > 0 ? (category.spent / total * 100).toFixed(1) : '0'}%` : ''}</span></button></li>)}
          </ul>
        </div>
        <section id={detailId} className="budget-spending__detail" aria-label={`Detalle de la categoría seleccionada en ${currency}`}>
          <div aria-live="polite" aria-atomic="true">
            <h4>{selected.name}</h4>
            <p className="mt-1 text-sm text-ledger-muted">{slices.length > 1 ? `${total > 0 ? (selected.spent / total * 100).toFixed(1) : '0'}% del gasto en ${currency}` : spentPercent !== null ? `${spentPercent.toFixed(1)}% de los recursos del período` : `Movimientos en ${currency}`}</p>
            <dl className="budget-spending__metrics">
              <div className={`budget-spending__available${selected.available !== null && selected.available < 0 ? ' is-negative' : ''}`}><dt>Te queda este período</dt><dd>{selected.available === null ? 'Sin presupuesto' : money(selected.available)}</dd></div>
              <div><dt>Recursos del período</dt><dd>{selected.spendable === null ? 'Sin recursos calculados' : money(selected.spendable)}</dd></div>
              <div><dt>Ya gastaste</dt><dd>{money(selected.spent)}</dd></div>
            </dl>
            {selected.available !== null && selected.available < 0 && <p className="budget-spending__warning">Disponible negativo: {money(Math.abs(selected.available))} por cubrir.</p>}
            {selected.available !== null && selected.available >= 0 && spentPercent !== null && spentPercent >= alertThreshold && <p className="budget-spending__warning">Se alcanzó el umbral de {alertThreshold}% de los recursos del período; queda {money(selected.available)} disponible.</p>}
          </div>
          <Link className="budget-spending__budget-link" href={`/presupuestos/categorias?month=${period}#categoria-${selected.id}-${currency.toLowerCase()}`} aria-label={`Abrir el presupuesto de ${selected.name} en ${currency} para ${period}`}>
            Abrir presupuesto de esta categoría <span aria-hidden="true">→</span>
          </Link>
          {selected.adjustments && <details className="budget-spending__breakdown"><summary>Cómo se compone el disponible</summary><dl className="budget-spending__metrics"><div><dt>Asignado este mes</dt><dd>{money(selected.adjustments.assigned)}</dd></div><div><dt>{selected.adjustments.rollover < 0 ? 'Déficit anterior' : 'Sobrante anterior'}</dt><dd>{money(selected.adjustments.rollover)}</dd></div><div><dt>Gasto confirmado</dt><dd>− {money(selected.spent)}</dd></div><div><dt>Ajustes de ahorro</dt><dd>{money(selected.adjustments.savingsNet)}</dd></div><div><dt>Transferencias netas</dt><dd>{money(selected.adjustments.transfers)}</dd></div><div><dt>Rendimiento estimado</dt><dd>{money(selected.adjustments.yieldAmount)}</dd></div></dl></details>}
          {selected.destinations.length > 0 && <div className="budget-spending__destinations"><p className="budget-spending__destination-heading">{selected.destinations.length === 1 ? 'Dónde está asignada' : 'Dónde está asignada esta categoría'}</p><ul className="budget-spending__sources">{selected.destinations.map((destination) => <li key={destination.id}><Link href={`#${destinationAnchor(destination)}`} onClick={() => revealAccount(destinationAnchor(destination))} aria-label={`Ver ${destination.isPocket ? `bolsillo ${destination.name} en ${destination.accountName}` : `cuenta ${destination.name}`} en el resumen`}><span className="budget-spending__source-name">{destination.isPocket ? <><small>{destination.accountName}</small><strong>{destination.name}</strong></> : <strong>{destination.name}</strong>}{!destination.isActive && <small>Inactiva</small>}</span><span className="budget-spending__source-action">Ver {destination.isPocket ? 'bolsillo' : 'cuenta'}</span></Link></li>)}</ul></div>}
          <p className="mt-4 text-xs leading-5 text-ledger-muted">El disponible incluye asignaciones, movimientos y ajustes del destino.</p>
        </section>
      </div>
      <details className="context-chart__data"><summary>Ver todos los valores · {currency}</summary><dl>{categories.map((category) => <div key={category.id} className="budget-spending__data-row"><dt>{category.name}</dt><dd>Recursos del período: {category.spendable === null ? 'Sin recursos calculados' : money(category.spendable)} · Gasto: {money(category.spent)} · Disponible: {category.available === null ? 'Sin presupuesto' : money(category.available)}</dd></div>)}</dl></details>
    </>}
  </article>
}
