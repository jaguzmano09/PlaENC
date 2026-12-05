import { createClient } from '@/lib/supabase/server'
import { getMonthSummary, getPendingReviewCount } from '@/lib/data/dashboard'
import { currentYearMonth, formatYearMonth, todayInBogota } from '@/lib/date-utils'
import { getCategoryLocationBudgets } from '@/lib/data/category-location-budgets'
import { formatMoney } from '@/lib/finance/currency'
import { calculateAvailableBalance } from '@/lib/finance/available'
import { getDashboardAccountAmounts } from '@/lib/finance/dashboard-account'
import { getDailyCopReferenceRates } from '@/lib/finance/exchange-rates'
import type { ReactNode } from 'react'
import Link from 'next/link'
import ChartCard from '@/components/ui/chart-card'

function periodToMonthStart(period?: string) {
  if (!period?.match(/^\d{4}-(0[1-9]|1[0-2])$/)) return `${currentYearMonth()}-01`
  return `${period}-01`
}

function formatCOP(amount: number) {
  return amount.toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
}

const inputClass = 'input'

type DashboardCategory = { id: string; name: string }
type DashboardWallet = { id: string; name: string; account_id: string; accounts: { name: string } | null }
type DashboardAccount = { id: string; name: string; is_active: boolean; currency_code: string }
type CategoryBudget = { category_id: string; alert_threshold_percent: number | null }
type WalletBudget = { wallet_id: string; assigned_amount: number; rollover_amount: number; total_budget: number; alert_threshold_percent: number | null }

export default async function DashboardHomePage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>
}) {
  const filters = await searchParams
  const supabase = await createClient()
  const monthStart = periodToMonthStart(filters.period)
  const selectedPeriod = monthStart.slice(0, 7)
  const summaryPromise = getMonthSummary(supabase, monthStart)
  const categoryLocationBudgetsPromise = getCategoryLocationBudgets(supabase, monthStart, summaryPromise)
  const [
    { data: categoriesData },
    { data: walletsData },
    { data: accountsData },
    { data: foreignAccountsData },
    { data: categoryBudgetsData },
    { data: walletBudgetsData },
    summary,
    pendingCount,
    locationBudgetsByCategory,
  ] = await Promise.all([
    supabase.from('categories').select('id, name'),
    supabase.from('wallets').select('id, name, account_id, accounts(name)').eq('is_active', true),
    supabase.from('accounts').select('id, name, is_active, currency_code').eq('is_active', true).eq('currency_code', 'COP').order('name'),
    supabase.from('accounts').select('id, name, is_active, currency_code').eq('is_active', true).neq('currency_code', 'COP').order('name'),
    supabase.from('category_budgets').select('category_id, alert_threshold_percent').eq('period_month', monthStart),
    supabase.from('wallet_budgets').select('wallet_id, assigned_amount, rollover_amount, total_budget, alert_threshold_percent').eq('period_month', monthStart).not('wallet_id', 'is', null),
    summaryPromise,
    getPendingReviewCount(supabase),
    categoryLocationBudgetsPromise,
  ])

  const categories = categoriesData as DashboardCategory[] | null
  const accounts = accountsData as DashboardAccount[] | null
  const foreignAccounts = (foreignAccountsData ?? []) as DashboardAccount[]
  const foreignCurrencies = Array.from(new Set(foreignAccounts.map((account) => account.currency_code)))
  const foreignSummaries = new Map(await Promise.all(foreignCurrencies.map(async (currency) => [currency, await getMonthSummary(supabase, monthStart, currency)] as const)))
  const foreignCopRates = await getDailyCopReferenceRates(foreignCurrencies, todayInBogota())
  const foreignTotals = foreignCurrencies.map((currency) => ({
    currency,
    amount: foreignAccounts.filter((account) => account.currency_code === currency).reduce(
      (total, account) => total + (foreignSummaries.get(currency)?.accountById.get(account.id)?.balance ?? 0), 0,
    ),
    rate: foreignCopRates[currency],
  }))
  const foreignTotalCop = foreignTotals.reduce((total, item) => total + (item.rate ? item.amount * item.rate.rateToCop : 0), 0)
  const missingForeignRates = foreignTotals.filter((item) => !item.rate).length
  const copAccountIds = new Set((accounts ?? []).map((account) => account.id))
  const wallets = ((walletsData ?? []) as DashboardWallet[]).filter((wallet) => copAccountIds.has(wallet.account_id))
  const categoryBudgets = categoryBudgetsData as CategoryBudget[] | null
  const walletBudgets = walletBudgetsData as WalletBudget[] | null
  const categoryBudgetById = new Map((categoryBudgets ?? []).map((budget) => [budget.category_id, budget]))

  const categoryNameById = new Map((categories ?? []).map((c) => [c.id, c.name]))
  const dailyExpenses = Array.from(summary.expenseCharts.daily, ([date, value]) => ({ name: date.slice(8, 10), value })).sort((a, b) => a.name.localeCompare(b.name))
  const categoryExpenses = Array.from(summary.expenseCharts.categories, ([id, value]) => ({ name: categoryNameById.get(id) ?? 'Sin categoría', value })).sort((a, b) => b.value - a.value)
  const leadingExpense = categoryExpenses[0]
  const confirmedExpenseTotal = categoryExpenses.reduce((total, category) => total + category.value, 0)
  const walletsByAccount = new Map<string, DashboardWallet[]>()
  for (const wallet of wallets ?? []) {
    const list = walletsByAccount.get(wallet.account_id) ?? []
    list.push(wallet)
    walletsByAccount.set(wallet.account_id, list)
  }
  const walletsToDisplay = (wallets ?? []).filter((wallet) => {
    const budget = (walletBudgets ?? []).find((item) => item.wallet_id === wallet.id)
    return summary.walletIdsWithMovement.has(wallet.id)
      || Number(budget?.total_budget ?? 0) > 0
      || Number(budget?.assigned_amount ?? 0) > 0
      || Number(budget?.rollover_amount ?? 0) !== 0
  })
  const accountsWithMovement = (accounts ?? []).filter((account) => {
    const accountSummary = summary.accountById.get(account.id)
    return accountSummary
      ? accountSummary.ingreso > 0
        || accountSummary.gasto > 0
        || accountSummary.ahorro !== 0
        || accountSummary.inversion > 0
        || accountSummary.transferencia > 0
        || accountSummary.transferIn > 0
        || accountSummary.transferOut > 0
        || accountSummary.rollover !== 0
      : false
  })
  const accountsWithoutMovement = (accounts ?? []).filter((account) => !accountsWithMovement.some((item) => item.id === account.id))
  const categoryBudgetStats = Array.from(locationBudgetsByCategory.values()).reduce(
    (totals, budget) => ({ total: totals.total + budget.budget, spent: totals.spent + budget.spent }),
    { total: 0, spent: 0 },
  )
  const budgetedDestinations = Array.from(locationBudgetsByCategory.values()).reduce((count, budget) => count + budget.locations, 0)
  const categoryBudgetsWithActivity = Array.from(locationBudgetsByCategory.entries())
    .filter(([, budget]) => budget.budget !== 0 || budget.spent !== 0 || budget.available !== 0)
    .map(([category_id, values]) => ({ category_id, ...values, alert_threshold_percent: categoryBudgetById.get(category_id)?.alert_threshold_percent ?? null }))
  const categoryHighlights = categoryBudgetsWithActivity.map((budget) => {
    const total = budget.budget
    const spent = budget.spent
    return {
      name: categoryNameById.get(budget.category_id) ?? 'Categoría',
      total,
      spent,
      remaining: budget.available,
      percent: total > 0 ? (spent / total) * 100 : 0,
    }
  })
  const categoryHighlight = categoryHighlights
    .filter((category) => category.total > 0 && (category.remaining < 0 || category.percent >= 80))
    .sort((a, b) => {
      const aPriority = a.remaining < 0 ? 0 : a.percent >= 80 ? 1 : 2
      const bPriority = b.remaining < 0 ? 0 : b.percent >= 80 ? 1 : 2
      return aPriority - bPriority || b.percent - a.percent
    })[0]
  const accountHighlights = accountsWithMovement.map((account) => {
    const accountSummary = summary.accountById.get(account.id)
    const { balance, beforeOutflow: available } = getDashboardAccountAmounts(accountSummary)
    return {
      name: account.name,
      balance,
      percent: available > 0 ? (balance / available) * 100 : 0,
    }
  })
  const accountHighlight = accountHighlights
    .filter((account) => account.balance < 0 || account.percent <= 20)
    .sort((a, b) => {
      const aPriority = a.balance < 0 ? 0 : a.percent <= 20 ? 1 : 2
      const bPriority = b.balance < 0 ? 0 : b.percent <= 20 ? 1 : 2
      return aPriority - bPriority || a.percent - b.percent
    })[0]
  const quickActions = [
    { href: `/transacciones?period=${selectedPeriod}`, label: 'Movimientos' },
    { href: `/presupuestos/categorias?month=${selectedPeriod}`, label: `Presupuestos · ${budgetedDestinations}` },
    { href: '/transacciones/ocr', label: 'Registrar factura' },
    { href: '/revision', label: pendingCount > 0 ? `Revisión · ${pendingCount} por revisar` : 'Revisión' },
  ]

  return (
    <div className="origin-dashboard space-y-9 pb-8">
      <header className="origin-dashboard__header grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div>
          <p className="origin-dashboard__period">{formatYearMonth(selectedPeriod)} · COP</p>
          <h1 className="mt-2 font-serif text-3xl leading-tight tracking-tight text-ledger-text sm:text-4xl">Tu plata, en contexto</h1>
          <p className="mt-2 text-sm text-ledger-muted">Lo que registraste, dónde está asignado y qué necesita tu atención.</p>
          {pendingCount > 0 && (
            <Link href="/revision" className="mt-4 inline-flex items-center gap-2 border-b border-amber-700 pb-1 text-sm font-semibold text-amber-800 hover:text-amber-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700">
              <span className="h-2 w-2 rounded-full bg-amber-600" aria-hidden="true" />
              {pendingCount} {pendingCount === 1 ? 'movimiento por revisar' : 'movimientos por revisar'} · todos los meses
            </Link>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-3 lg:justify-end">
        <form method="get" className="flex flex-wrap items-end gap-2">
          <div className="min-w-40">
            <label htmlFor="dashboard-period" className="block text-xs font-medium text-ledger-muted">Periodo</label>
            <input id="dashboard-period" type="month" name="period" defaultValue={selectedPeriod} className={`${inputClass} mt-1 w-full`} />
          </div>
          <button type="submit" className="btn btn-primary">Aplicar</button>
          {selectedPeriod !== currentYearMonth() && <Link href="/" className="btn btn-secondary">Mes actual</Link>}
        </form>
        <Link href="/transacciones/nueva" className="btn btn-primary">Registrar movimiento</Link>
        </div>
      </header>

      <section aria-label="Balance y movimientos del periodo" className="origin-dashboard__overview overflow-hidden">
        <div className="grid lg:grid-cols-[minmax(17rem,1.1fr)_1.9fr]">
          <div className="origin-dashboard__summary-primary flex flex-col justify-between p-6 text-white sm:p-8">
            <div>
              <p className="text-sm font-medium text-white/80">Resultado calculado del periodo · COP</p>
              <p className="mt-3 break-words text-4xl font-semibold tabular-nums tracking-tight sm:text-5xl">{formatCOP(summary.balance)}</p>
            </div>
            <p className="mt-5 max-w-sm text-sm leading-6 text-white/85">Incluye movimientos confirmados, sobrante anterior y rendimiento estimado. No equivale al saldo bancario.</p>
          </div>
          <dl className="origin-dashboard__overview-stats grid grid-cols-2 gap-x-6 gap-y-5 p-6 sm:grid-cols-4 sm:p-8">
            <SummaryStat label="Ingresos" value={summary.totals.ingreso} />
            <SummaryStat label="Saldo anterior" value={summary.rolloverTotal} />
            <SummaryStat label="Gastos" value={summary.totals.gasto} />
            <SummaryStat label="Ahorro" value={summary.totals.ahorro} />
          </dl>
        </div>
      </section>

      {foreignTotals.length > 0 && (
        <section aria-labelledby="foreign-total-title" className="origin-dashboard__foreign-total rounded-xl bg-white px-5 py-5 sm:px-7">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div>
              <h2 id="foreign-total-title" className="font-serif text-xl text-ledger-text">Tus otras monedas</h2>
              <p className="mt-1 text-sm text-ledger-muted">Total calculado del periodo en cada moneda; conversión de referencia, no tasa de tu operación.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {foreignTotals.map((item) => <span key={item.currency} className="rounded-lg bg-ledger-paper px-3 py-1.5 text-sm font-semibold tabular-nums text-ledger-text">{formatMoney(item.amount, item.currency)}</span>)}
              </div>
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-ledger-muted">Equivalente referencial en COP</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-ledger-green">{missingForeignRates === foreignTotals.length ? 'Sin tasas disponibles' : formatCOP(foreignTotalCop)}</p>
              {missingForeignRates > 0 && <p className="mt-1 text-xs text-amber-800">{missingForeignRates} {missingForeignRates === 1 ? 'moneda sin tasa; no incluida' : 'monedas sin tasa; no incluidas'} en el equivalente.</p>}
              {missingForeignRates === 0 && <p className="mt-1 text-xs text-ledger-muted">Tasas diarias de referencia; pueden diferir del P2P.</p>}
            </div>
          </div>
        </section>
      )}

      <section aria-labelledby="dashboard-reading-title" className="origin-dashboard__reading">
        <div>
          <h2 id="dashboard-reading-title" className="font-serif text-xl text-ledger-text sm:text-2xl">Una lectura del mes</h2>
          <p className="mt-1 text-sm text-ledger-muted">Un punto de partida para entender tus movimientos confirmados.</p>
        </div>
        <div className="origin-dashboard__reading-fact">
          {leadingExpense ? (
            <p className="text-sm text-ledger-text"><strong className="font-semibold">{leadingExpense.name}</strong> concentra {confirmedExpenseTotal > 0 ? Math.round(leadingExpense.value / confirmedExpenseTotal * 100) : 0}% de tus gastos registrados en COP ({formatCOP(leadingExpense.value)}).</p>
          ) : <p className="text-sm text-ledger-text">Aún no hay gastos confirmados en COP para este periodo.</p>}
          <Link href={`/transacciones?period=${selectedPeriod}`} className="text-sm font-semibold text-ledger-green underline underline-offset-4">Explorar movimientos</Link>
        </div>
      </section>

      <nav aria-label="Accesos principales" className="origin-dashboard__actions grid grid-cols-2 gap-2 sm:grid-cols-4">
        {quickActions.map((action) => (
          <a key={action.href} href={action.href} className="min-h-10 content-center text-sm font-medium text-ledger-text underline decoration-ledger-green/35 underline-offset-4 transition-colors hover:text-ledger-green focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ledger-green motion-reduce:transition-none">
            {action.label}
          </a>
        ))}
      </nav>

      <section aria-labelledby="expense-charts-title" className="origin-dashboard__charts">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="expense-charts-title" className="font-serif text-2xl text-ledger-text">Así se movieron tus gastos</h2>
            <p className="mt-1 text-sm text-ledger-muted">Cuándo gastaste y en qué categorías, con movimientos confirmados en COP.</p>
          </div>
          <Link href={`/transacciones?period=${selectedPeriod}`} className="text-sm font-medium text-ledger-green underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ledger-green">
            Ver movimientos
          </Link>
        </div>
        <div className="origin-dashboard__chart-grid mt-5 grid gap-4 lg:grid-cols-[1.35fr_1fr]">
          <ChartCard title="Ritmo diario" description="Gastos registrados por día." data={dailyExpenses} />
          <ChartCard title="Reparto por categoría" description="Participación de cada categoría en el gasto." data={categoryExpenses} variant="donut" />
        </div>
      </section>

      <details open className="origin-dashboard__ledger overflow-hidden">
        <summary className="cursor-pointer list-none py-5 [&::-webkit-details-marker]:hidden sm:py-6">
          <div className="flex items-start gap-3">
            <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ledger-green/10 text-ledger-green" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d="M4 19V5M4 19h16M8 16v-4M12 16V8M16 16v-6" strokeLinecap="round" />
              </svg>
            </span>
            <div>
              <h2 className="font-serif text-xl text-ledger-text sm:text-2xl">Presupuesto por categoría</h2>
              <p className="mt-1 text-sm text-ledger-muted">Controla el consumo y el saldo disponible de cada categoría.</p>
            </div>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-ledger-line pt-4 sm:grid-cols-3">
            <div><dt className="text-xs text-ledger-muted">Categorías activas</dt><dd className="mt-1 text-base font-semibold text-ledger-text">{categoryBudgetsWithActivity.length}</dd></div>
            <div><dt className="text-xs text-ledger-muted">Presupuesto total</dt><dd className="mt-1 text-base font-semibold text-ledger-text">{formatCOP(categoryBudgetStats.total)}</dd></div>
            <div className="col-span-2 sm:col-span-1"><dt className="text-xs text-ledger-muted">Consumido</dt><dd className="mt-1 text-base font-semibold text-amber-800">{formatCOP(categoryBudgetStats.spent)}</dd></div>
          </dl>
          {categoryHighlight && (
            <div className={`mt-3 flex items-center gap-3 rounded-xl border px-3 py-2.5 ${categoryHighlight.remaining < 0 ? 'border-red-200 bg-red-50/70' : 'border-amber-200 bg-amber-50/70'}`}>
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm ${categoryHighlight.remaining < 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`} aria-hidden="true">
                !
              </span>
              <p className="text-xs text-ledger-text">
                <span className="font-semibold">{categoryHighlight.name}</span>{' '}
                {categoryHighlight.remaining < 0
                  ? `superó el presupuesto por ${formatCOP(Math.abs(categoryHighlight.remaining))}.`
                  : `lleva ${categoryHighlight.percent.toFixed(0)}% consumido; disponible ${formatCOP(categoryHighlight.remaining)}.`}
              </p>
            </div>
          )}
        </summary>
        <div className="border-t border-ledger-line py-4 sm:py-5">
          <div className="mb-3 flex justify-end">
          <a href={`/presupuestos/categorias?month=${selectedPeriod}`} className="text-sm font-medium text-ledger-green underline underline-offset-2 transition hover:text-ledger-text">
              Administrar presupuestos
            </a>
          </div>
          <div className="space-y-3">
          {categoryBudgetsWithActivity.map((budget) => {
            return (
              <BudgetCard
                key={budget.category_id}
                label={categoryNameById.get(budget.category_id) ?? 'Categoría'}
                spent={budget.spent}
                total={budget.budget}
                available={budget.available}
                alertThreshold={budget.alert_threshold_percent ? Number(budget.alert_threshold_percent) : undefined}
              >
                <BudgetMetric label="Presupuesto" value={budget.budget} />
                <BudgetMetric label="Gastos" value={budget.spent} />
                <BudgetMetric label="Transferencias netas" value={budget.transferMovement} />
                <BudgetMetric label="Rendimiento estimado" value={budget.yieldAmount} positive />
              </BudgetCard>
            )
          })}
          </div>
          {categoryBudgetsWithActivity.length === 0 && (
            <div className="rounded-2xl border border-dashed border-black/15 bg-white px-5 py-8 text-center">
              <p className="text-sm font-medium text-ledger-text">Aún no has asignado presupuesto por categoría.</p>
              <p className="mt-1 text-sm text-ledger-muted">Configura tus categorías para comenzar a controlar el mes.</p>
              <a href={`/presupuestos/categorias?month=${selectedPeriod}`} className="btn btn-primary btn-sm mt-4">
                Configurar presupuesto
              </a>
            </div>
          )}
        </div>
      </details>

      <section className="origin-dashboard__destinations space-y-8">
        <div>
          <h2 className="font-serif text-2xl text-ledger-text sm:text-3xl">Bolsillos y cuentas</h2>
          <p className="mt-2 text-sm text-ledger-muted">El saldo muestra el dinero registrado; el disponible refleja el presupuesto del periodo.</p>
          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-ledger-line pt-4 sm:grid-cols-3">
            <div><dt className="text-xs text-ledger-muted">Cuentas activas</dt><dd className="mt-1 text-base font-semibold text-ledger-text">{(accounts?.length ?? 0) + foreignAccounts.length}</dd></div>
            <div><dt className="text-xs text-ledger-muted">Con movimiento</dt><dd className="mt-1 text-base font-semibold text-ledger-green">{accountsWithMovement.length}</dd></div>
            <div className="col-span-2 sm:col-span-1"><dt className="text-xs text-ledger-muted">Sin actividad en COP</dt><dd className="mt-1 text-base font-semibold text-ledger-text">{accountsWithoutMovement.length}</dd></div>
          </dl>
          {accountHighlight && (
            <div className={`mt-3 flex items-center gap-3 rounded-xl border px-3 py-2.5 ${accountHighlight.balance < 0 ? 'border-red-200 bg-red-50/70' : 'border-amber-200 bg-amber-50/70'}`}>
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm ${accountHighlight.balance < 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`} aria-hidden="true">
                !
              </span>
              <p className="text-xs text-ledger-text">
                <span className="font-semibold">{accountHighlight.name}</span>{' '}
                {accountHighlight.balance < 0
                  ? `tiene un saldo negativo de ${formatCOP(Math.abs(accountHighlight.balance))}.`
                  : `conserva solo ${accountHighlight.percent.toFixed(0)}% disponible (${formatCOP(accountHighlight.balance)}).`}
              </p>
            </div>
          )}
        </div>
      <details id="wallet-overview" className="border-t border-ledger-line overflow-hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 border-b border-ledger-line py-5 [&::-webkit-details-marker]:hidden sm:py-6">
          <div className="flex items-start gap-3">
            <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d="M5 7.5h14A1.5 1.5 0 0 1 20.5 9v8A1.5 1.5 0 0 1 19 18.5H5A1.5 1.5 0 0 1 3.5 17V9A1.5 1.5 0 0 1 5 7.5Z" />
                <path d="M16 12h4.5v3H16a1.5 1.5 0 0 1 0-3ZM6.5 7.5V6A1.5 1.5 0 0 1 8 4.5h9A1.5 1.5 0 0 1 18.5 6v1.5" />
              </svg>
            </span>
            <div>
              <h2 className="font-serif text-xl text-ledger-text sm:text-2xl">Bolsillos</h2>
              <p className="mt-1 text-sm text-ledger-muted">Solo cuenta los bolsillos con presupuesto o movimientos en el periodo seleccionado.</p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-700">
            {walletsToDisplay.length} {walletsToDisplay.length === 1 ? 'bolsillo activo' : 'bolsillos activos'}
          </span>
        </summary>
        <div className="space-y-3 py-2">
          {walletsToDisplay.map((wallet) => {
            const budget = (walletBudgets ?? []).find((item) => item.wallet_id === wallet.id)
            const spent = summary.gastoByWallet.get(wallet.id) ?? 0
            const total = Number(budget?.total_budget ?? 0)
            const yieldAmount = summary.yieldByWallet.get(wallet.id) ?? 0
            const available = calculateAvailableBalance({
              funded: total,
              spent,
              savingsNet: summary.savingsByWallet.get(wallet.id) ?? 0,
              transferIn: summary.transferByWallet.get(wallet.id) ?? 0,
              yieldAmount,
            })
            return (
              <BudgetCard
                key={wallet.id}
                label={wallet.name}
                sublabel={wallet.accounts?.name}
                spent={spent}
                total={total}
                available={available}
                alertThreshold={budget?.alert_threshold_percent ? Number(budget.alert_threshold_percent) : undefined}
              >
                <BudgetMetric label="Asignado" value={Number(budget?.assigned_amount ?? 0)} />
                <BudgetMetric label={Number(budget?.rollover_amount ?? 0) < 0 ? 'Déficit anterior' : 'Sobrante'} value={Number(budget?.rollover_amount ?? 0)} />
                <BudgetMetric label="Disponible del presupuesto" value={available} positive />
                <BudgetMetric label="Ahorro neto" value={summary.savingsByWallet.get(wallet.id) ?? 0} />
                <BudgetMetric label="Rendimientos" value={yieldAmount} positive />
              </BudgetCard>
            )
          })}
          {walletsToDisplay.length === 0 && (
            <p className="py-4 text-sm text-ledger-muted">No hay bolsillos con presupuesto o movimientos para este periodo.</p>
          )}
        </div>
      </details>

      <details className="border-t border-ledger-line overflow-hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 border-b border-ledger-line py-5 [&::-webkit-details-marker]:hidden sm:py-6">
          <div className="flex items-start gap-3">
            <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7">
                <rect x="4" y="5" width="16" height="14" rx="2" />
                <path d="M4 9h16M8 14h3M8 16.5h6" strokeLinecap="round" />
              </svg>
            </span>
            <div>
              <h2 className="font-serif text-xl text-ledger-text sm:text-2xl">Estado de cuentas</h2>
              <p className="mt-1 text-sm text-ledger-muted">Consulta saldos y movimientos en su moneda original.</p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-sky-100 px-3 py-1 text-xs font-medium text-sky-700">
            {(accounts?.length ?? 0) + foreignAccounts.length} activas
          </span>
        </summary>
        <div className="py-4 sm:py-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs text-ledger-muted">Cuentas COP con movimientos en {formatYearMonth(selectedPeriod)}.</p>
          </div>
          <span className="hidden rounded-full bg-ledger-green/10 px-3 py-1 text-xs font-medium text-ledger-green sm:inline-flex">
            {accountsWithMovement.length} con movimiento
          </span>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {accountsWithMovement.map((account) => {
            const accountSummary = summary.accountById.get(account.id)
            const rollover = accountSummary?.rollover ?? 0
            const yieldAmount = accountSummary?.yield ?? 0
            const { balance, outflow, beforeOutflow: availableBeforeOutflow } = getDashboardAccountAmounts(accountSummary)
            const outflowPercent = availableBeforeOutflow > 0
              ? Math.min((outflow / availableBeforeOutflow) * 100, 100)
              : 0

            return (
              <article key={account.id} className="origin-dashboard__account-tile min-w-0 p-4 sm:p-5">
                <div className="pb-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ledger-green text-white shadow-sm" aria-hidden="true">
                        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
                          <rect x="3" y="5" width="18" height="14" rx="2" />
                          <path d="M3 9h18M16 14h2" />
                        </svg>
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-ledger-text">{account.name}</p>
                        <p className="mt-0.5 text-xs text-ledger-muted">Periodo seleccionado</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={`text-xl font-semibold tracking-tight ${balance >= 0 ? 'text-ledger-green' : 'text-red-700'}`}>
                        {formatCOP(balance)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ledger-muted">{balance >= 0 ? 'Valor calculado, con estimaciones' : 'Valor calculado negativo'}</p>
                    </div>
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-y border-ledger-line py-3 text-xs sm:grid-cols-4">
                  <div><dt className="text-ledger-muted">Rendimiento estimado</dt><dd className="mt-1 font-medium text-ledger-green">{formatCOP(yieldAmount)}</dd></div>
                  <div><dt className="text-ledger-muted">Disponible antes de salidas</dt><dd className="mt-1 font-medium text-ledger-text">{formatCOP(availableBeforeOutflow)}</dd></div>
                  <div><dt className="text-ledger-muted">Salidas del periodo</dt><dd className="mt-1 font-medium text-ledger-text">{formatCOP(outflow)}</dd></div>
                  <div><dt className="text-ledger-muted">{rollover < 0 ? 'Déficit anterior' : 'Sobrante incluido'}</dt><dd className="mt-1 font-medium text-ledger-text">{formatCOP(rollover)}</dd></div>
                </dl>
                <div className="pt-4">
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-ledger-muted">
                      <span>Uso de entradas</span>
                      <span>{outflowPercent.toFixed(0)}%</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ledger-line" role="progressbar" aria-label={`Uso de entradas: ${account.name}`} aria-valuenow={outflowPercent} aria-valuemin={0} aria-valuemax={100}>
                      <div className={`h-full rounded-full ${balance < 0 ? 'bg-red-700' : 'bg-ledger-green'}`} style={{ width: `${outflowPercent}%` }} />
                    </div>
                  </div>
                </div>
                {(walletsByAccount.get(account.id) ?? []).length > 0 && (
                  <p className="mt-4 border-t border-ledger-line pt-3 text-xs">
                    <a href="#wallet-overview" className="font-medium text-ledger-green underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ledger-green">
                      Ver {walletsByAccount.get(account.id)?.length ?? 0} bolsillos de {account.name}
                    </a>
                  </p>
                )}
              </article>
            )
          })}
          {accountsWithMovement.length === 0 && (
            <p className="py-4 text-sm text-ledger-muted">No hubo movimientos confirmados en cuentas COP durante este periodo.</p>
          )}
        </div>
        {foreignAccounts.length > 0 && <div className="mt-6 border-t border-ledger-line pt-5" aria-label="Cuentas multimoneda">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ledger-text">Cuentas multimoneda</h3>
              <p className="mt-1 text-xs text-ledger-muted">Disponible del periodo seleccionado; equivalente COP según una referencia diaria estimada.</p>
            </div>
            <Link href={`/cuentas?month=${selectedPeriod}`} className="text-xs font-medium text-ledger-green underline underline-offset-2">Administrar cuentas</Link>
          </div>
          <div className="mt-4 divide-y divide-ledger-line border-y border-ledger-line">
            {foreignAccounts.map((account) => {
              const balance = foreignSummaries.get(account.currency_code)?.accountById.get(account.id)?.balance ?? 0
              const rate = foreignCopRates[account.currency_code]
              return <article key={account.id} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center sm:gap-8">
                <div className="min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <h4 className="text-sm font-semibold text-ledger-text">{account.name}</h4>
                  <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800">{account.currency_code}</span>
                </div>
                <p className="mt-3 text-xs text-ledger-muted">Disponible en moneda original</p>
                <p className="mt-0.5 break-words text-xl font-semibold tabular-nums text-ledger-text">{formatMoney(balance, account.currency_code)}</p>
                </div>
                <div className="mt-3 border-t border-black/5 pt-3">
                  <p className="text-xs text-ledger-muted">Equivalente estimado en COP</p>
                  <p className="mt-0.5 text-base font-semibold tabular-nums text-ledger-green">{rate ? formatCOP(balance * rate.rateToCop) : 'Sin tasa disponible'}</p>
                  {rate && <p className="mt-1 text-[11px] leading-4 text-ledger-muted">1 {account.currency_code} = {formatCOP(rate.rateToCop)} · Frankfurter · {rate.rateDate}</p>}
                </div>
              </article>
            })}
          </div>
        </div>}
        {accountsWithoutMovement.length > 0 && (
          <details className="mt-5 overflow-hidden rounded-2xl border border-black/10 bg-white">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 [&::-webkit-details-marker]:hidden">
              <div>
                <p className="text-sm font-semibold text-ledger-text">Sin movimientos en este período</p>
                <p className="mt-1 text-xs text-ledger-muted">Estas cuentas no registraron actividad en el mes seleccionado.</p>
              </div>
              <span className="rounded-full bg-black/[0.04] px-3 py-1 text-xs font-medium text-ledger-muted">
                {accountsWithoutMovement.length} cuentas
              </span>
            </summary>
            <div className="grid gap-3 border-t border-black/5 bg-black/[0.015] p-4 sm:grid-cols-2">
              {accountsWithoutMovement.map((account) => (
                <div key={account.id} className="flex items-center justify-between rounded-xl border border-black/5 bg-white px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-ledger-text">{account.name}</p>
                    <p className="mt-1 text-xs text-ledger-muted">Sin actividad mensual</p>
                  </div>
                  <span className="h-2 w-2 rounded-full bg-black/20" aria-hidden="true" />
                </div>
              ))}
            </div>
          </details>
        )}
        </div>
      </details>
      </section>
    </div>
  )
}

function SummaryStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs leading-5 text-ledger-muted">{label}</dt>
      <dd className="mt-1 break-words text-base font-semibold tabular-nums tracking-tight text-ledger-text sm:text-lg">{formatCOP(value)}</dd>
    </div>
  )
}

function BudgetCard({ label, sublabel, spent, total, available, alertThreshold, children }: {
  label: string; sublabel?: string; spent: number; total: number; available: number; alertThreshold?: number; children?: ReactNode
}) {
  const rawPercent = total > 0 ? (spent / total) * 100 : 0
  const percent = Math.min(Math.max(rawPercent, 0), 100)
  const isOverThreshold = alertThreshold !== undefined && total > 0 && rawPercent >= alertThreshold
  const isOverBudget = available < 0
  const tone = isOverBudget ? 'bg-red-700' : isOverThreshold ? 'bg-amber-600' : 'bg-ledger-green'

  return (
    <article className="origin-dashboard__location-tile p-4 sm:p-5">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(8rem,0.9fr)_auto] sm:items-center sm:gap-6">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 shrink-0 rounded-full ${tone}`} aria-hidden="true" />
            <p className="min-w-0 break-words text-sm font-semibold leading-5 text-ledger-text">{label}</p>
          </div>
          {sublabel && <p className="mt-1 pl-4 text-xs text-ledger-muted">Cuenta: {sublabel}</p>}
          <p className="mt-1 pl-4 text-xs text-ledger-muted">{rawPercent.toFixed(0)}% usado</p>
        </div>
        <div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-ledger-line" role="progressbar" aria-label={`Presupuesto usado: ${label}`} aria-valuenow={Math.min(Math.max(rawPercent, 0), 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full ${tone}`} style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-ledger-muted">{formatCOP(spent)} de {formatCOP(total)}</p>
        </div>
        <div className="sm:min-w-36 sm:text-right">
          <p className="text-[11px] text-ledger-muted">Disponible del presupuesto</p>
          <p className={`mt-0.5 text-base font-semibold tabular-nums ${isOverBudget ? 'text-red-700' : 'text-ledger-green'}`}>{formatCOP(available)}</p>
        </div>
      </div>
      {children && <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-2 border-t border-ledger-line pt-3 sm:grid-cols-4">{children}</dl>}
      {isOverBudget && <p className="mt-3 text-xs font-medium text-red-700">Presupuesto superado.</p>}
      {isOverThreshold && !isOverBudget && <p className="mt-3 text-xs font-medium text-amber-800">Alcanzaste el umbral del {alertThreshold}%.</p>}
    </article>
  )
}

function BudgetMetric({ label, value, positive = false }: { label: string; value: number; positive?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ledger-muted">{label}</dt>
      <dd className={`mt-1 break-words text-sm font-medium tabular-nums ${positive ? 'text-ledger-green' : 'text-ledger-text'}`}>{formatCOP(value)}</dd>
    </div>
  )
}
