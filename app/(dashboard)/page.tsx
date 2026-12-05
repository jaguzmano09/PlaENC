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
type DashboardWallet = { id: string; name: string; account_id: string; category_id: string | null; is_active: boolean; accounts: { name: string } | null }
type DashboardAccount = { id: string; name: string; is_active: boolean; currency_code: string; category_id: string | null; has_wallets: boolean }
type CategoryBudget = { category_id: string; alert_threshold_percent: number | null }
type WalletBudget = { wallet_id: string; assigned_amount: number; rollover_amount: number; total_budget: number; alert_threshold_percent: number | null }
type AccountBudget = { account_id: string; assigned_amount: number; rollover_amount: number; total_budget: number }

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
    { data: accountBudgetsData },
    summary,
    pendingCount,
    locationBudgetsByCategory,
  ] = await Promise.all([
    supabase.from('categories').select('id, name'),
    supabase.from('wallets').select('id, name, account_id, category_id, is_active, accounts(name)'),
    supabase.from('accounts').select('id, name, is_active, currency_code, category_id, has_wallets').eq('currency_code', 'COP').order('name'),
    supabase.from('accounts').select('id, name, is_active, currency_code, category_id, has_wallets').neq('currency_code', 'COP').order('name'),
    supabase.from('category_budgets').select('category_id, alert_threshold_percent').eq('period_month', monthStart),
    supabase.from('wallet_budgets').select('wallet_id, assigned_amount, rollover_amount, total_budget, alert_threshold_percent').eq('period_month', monthStart).not('wallet_id', 'is', null),
    supabase.from('wallet_budgets').select('account_id, assigned_amount, rollover_amount, total_budget').eq('period_month', monthStart).is('wallet_id', null).not('account_id', 'is', null),
    summaryPromise,
    getPendingReviewCount(supabase),
    categoryLocationBudgetsPromise,
  ])

  const categories = categoriesData as DashboardCategory[] | null
  const allCopAccounts = (accountsData ?? []) as DashboardAccount[]
  const accounts = allCopAccounts.filter((account) => account.is_active)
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
  const copAccountIds = new Set(allCopAccounts.map((account) => account.id))
  const wallets = ((walletsData ?? []) as DashboardWallet[]).filter((wallet) => copAccountIds.has(wallet.account_id))
  const categoryBudgets = categoryBudgetsData as CategoryBudget[] | null
  const walletBudgets = walletBudgetsData as WalletBudget[] | null
  const accountBudgets = accountBudgetsData as AccountBudget[] | null
  const accountBudgetById = new Map((accountBudgets ?? []).map((budget) => [budget.account_id, budget]))
  const categoryBudgetById = new Map((categoryBudgets ?? []).map((budget) => [budget.category_id, budget]))

  const categoryNameById = new Map((categories ?? []).map((c) => [c.id, c.name]))
  const dailyExpenses = Array.from(summary.expenseCharts.daily, ([date, value]) => ({ name: date.slice(8, 10), value })).sort((a, b) => a.name.localeCompare(b.name))
  const categoryExpenses = Array.from(summary.expenseCharts.categories, ([id, value]) => ({ name: categoryNameById.get(id) ?? 'Sin categoría', value })).sort((a, b) => b.value - a.value)
  const leadingExpense = categoryExpenses[0]
  const confirmedExpenseTotal = categoryExpenses.reduce((total, category) => total + category.value, 0)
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
  const categoryBudgetStats = Array.from(locationBudgetsByCategory.values()).reduce(
    (totals, budget) => ({ total: totals.total + budget.budget, spent: totals.spent + budget.spent, available: totals.available + budget.available }),
    { total: 0, spent: 0, available: 0 },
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
      percent: available > 0 ? (balance / available) * 100 : null,
    }
  })
  const accountHighlight = accountHighlights
    .filter((account) => account.balance < 0 || (account.percent !== null && account.percent <= 20))
    .sort((a, b) => {
      const aPriority = a.balance < 0 ? 0 : a.percent !== null && a.percent <= 20 ? 1 : 2
      const bPriority = b.balance < 0 ? 0 : b.percent !== null && b.percent <= 20 ? 1 : 2
      return aPriority - bPriority || (a.percent ?? 0) - (b.percent ?? 0)
    })[0]
  const quickActions = [
    { href: `/transacciones?period=${selectedPeriod}`, label: 'Movimientos' },
    { href: `/presupuestos/categorias?month=${selectedPeriod}`, label: `Presupuestos · ${budgetedDestinations}` },
    { href: '/transacciones/ocr', label: 'Registrar factura' },
    { href: '/revision', label: pendingCount > 0 ? `Revisión · ${pendingCount} por revisar` : 'Revisión' },
  ]
  const dashboardDestinations = [
    ...allCopAccounts.filter((account) => !account.has_wallets).map((account) => {
      const budget = accountBudgetById.get(account.id)
      const accountSummary = summary.accountById.get(account.id)
      const hasBudget = Boolean(budget)
      const funded = Number(budget?.total_budget ?? Number(budget?.assigned_amount ?? 0) + Number(budget?.rollover_amount ?? 0))
      const available = calculateAvailableBalance({
        funded,
        spent: accountSummary?.gasto ?? 0,
        savingsNet: accountSummary?.savingsNet ?? 0,
        transferIn: (accountSummary?.transferIn ?? 0) - (accountSummary?.transferOut ?? 0),
        yieldAmount: summary.yieldByAccount.get(account.id) ?? 0,
      })
      return {
        id: `account-${account.id}`,
        name: account.name,
        accountName: account.name,
        categoryName: account.category_id ? categoryNameById.get(account.category_id) ?? 'Categoría' : null,
        available: hasBudget ? available : null,
        assigned: Number(budget?.assigned_amount ?? 0),
        rollover: Number(budget?.rollover_amount ?? 0),
        spent: accountSummary?.gasto ?? 0,
        yieldAmount: summary.yieldByAccount.get(account.id) ?? 0,
        hasBudget,
        hasActivity: Boolean(accountSummary && (
          accountSummary.ingreso > 0 || accountSummary.gasto > 0 || accountSummary.ahorro !== 0
          || accountSummary.inversion > 0 || accountSummary.transferencia > 0
          || accountSummary.transferIn > 0 || accountSummary.transferOut > 0 || accountSummary.rollover !== 0
        )),
        isPocket: false,
        isActive: account.is_active,
      }
    }),
    ...wallets.map((wallet) => {
      const budget = (walletBudgets ?? []).find((item) => item.wallet_id === wallet.id)
      const hasBudget = Boolean(budget)
      const funded = Number(budget?.total_budget ?? Number(budget?.assigned_amount ?? 0) + Number(budget?.rollover_amount ?? 0))
      const spent = summary.gastoByWallet.get(wallet.id) ?? 0
      const yieldAmount = summary.yieldByWallet.get(wallet.id) ?? 0
      const available = calculateAvailableBalance({
        funded,
        spent,
        savingsNet: summary.savingsByWallet.get(wallet.id) ?? 0,
        transferIn: summary.transferByWallet.get(wallet.id) ?? 0,
        yieldAmount,
      })
      return {
        id: `wallet-${wallet.id}`,
        name: wallet.name,
        accountName: wallet.accounts?.name ?? 'Cuenta',
        categoryName: wallet.category_id ? categoryNameById.get(wallet.category_id) ?? 'Categoría' : null,
        available: hasBudget ? available : null,
        assigned: Number(budget?.assigned_amount ?? 0),
        rollover: Number(budget?.rollover_amount ?? 0),
        spent,
        yieldAmount,
        hasBudget,
        hasActivity: summary.walletIdsWithMovement.has(wallet.id),
        isPocket: true,
        isActive: wallet.is_active,
      }
    }),
  ]
  const foreignAccountRows = foreignAccounts.map((account) => ({
    account,
    balance: foreignSummaries.get(account.currency_code)?.accountById.get(account.id)?.balance ?? 0,
    rate: foreignCopRates[account.currency_code],
  }))

  return (
    <main className="origin-dashboard space-y-8 pb-12">
      <header className="origin-dashboard__masthead flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="font-serif text-3xl leading-tight tracking-tight text-ledger-text sm:text-4xl">Tu dinero, en contexto</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-ledger-muted">
            {formatYearMonth(selectedPeriod)} · Conecta lo disponible con las cuentas, bolsillos y categorías del período.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <form method="get" className="flex flex-wrap items-end gap-2">
            <div className="min-w-40">
              <label htmlFor="dashboard-period" className="block text-xs font-medium text-ledger-muted">Período</label>
              <input id="dashboard-period" type="month" name="period" defaultValue={selectedPeriod} className={inputClass + ' mt-1 w-full'} />
            </div>
            <button type="submit" className="btn btn-secondary">Aplicar</button>
            {selectedPeriod !== currentYearMonth() && <Link href="/" className="btn btn-secondary">Mes actual</Link>}
          </form>
          <Link href="/transacciones/nueva" className="btn btn-primary">Registrar movimiento</Link>
        </div>
      </header>

      <section aria-label="Resumen financiero del período" className="origin-dashboard__summary">
        <div className="origin-dashboard__available">
          <div>
            <p className="text-sm font-semibold text-white/85">Disponible por presupuesto · COP</p>
            <p className="origin-dashboard__available-value">{formatCOP(categoryBudgetStats.available)}</p>
          </div>
          <p className="max-w-sm text-sm leading-6 text-white/80">
            Suma del disponible presupuestal de destinos COP con categoría asignada, incluidas ubicaciones inactivas con histórico del período. Incluye rendimiento estimado cuando aplica; no representa saldo bancario verificado.
          </p>
        </div>
        <dl className="origin-dashboard__period-ledger">
          <div><dt>Presupuesto por categoría</dt><dd>{formatCOP(categoryBudgetStats.total)}</dd></div>
          <div><dt>Gastos confirmados</dt><dd>{formatCOP(categoryBudgetStats.spent)}</dd></div>
          <div><dt>Resultado calculado del período</dt><dd>{formatCOP(summary.balance)}</dd></div>
          <div className="origin-dashboard__period-note"><dt>Cómo leerlo</dt><dd>El resultado incluye sobrantes y rendimiento estimado; su cálculo no es igual al disponible presupuestal por categoría.</dd></div>
        </dl>
        {foreignTotals.length > 0 && (
          <div className="origin-dashboard__currencies">
            <div className="flex items-baseline justify-between gap-3">
              <h2>Otras monedas</h2>
              <span className="text-xs text-ledger-muted">{foreignTotals.length} {foreignTotals.length === 1 ? 'moneda' : 'monedas'}</span>
            </div>
            <p className="mt-1 text-xs leading-5 text-ledger-muted">Resultado calculado del período en moneda original. La conversión es una referencia diaria, no una tasa de tu operación.</p>
            <dl className="mt-3 space-y-2">
              {foreignTotals.map((item) => (
                <div key={item.currency} className="origin-dashboard__currency-row">
                  <dt>
                    <span className="font-semibold text-ledger-text">{formatMoney(item.amount, item.currency)}</span>
                    {item.rate && <span className="block text-xs text-ledger-muted">1 {item.currency} = {formatCOP(item.rate.rateToCop)} · {item.rate.rateDate}</span>}
                    {!item.rate && <span className="block text-xs text-amber-800">Sin tasa de referencia disponible</span>}
                  </dt>
                  <dd>{item.rate ? formatCOP(item.amount * item.rate.rateToCop) : '—'}</dd>
                </div>
              ))}
            </dl>
            <div className="origin-dashboard__currency-total">
              <span>Equivalente referencial en COP</span>
              <strong>{missingForeignRates === foreignTotals.length ? 'Sin tasas disponibles' : formatCOP(foreignTotalCop)}</strong>
              {missingForeignRates > 0 && <small>{missingForeignRates} {missingForeignRates === 1 ? 'moneda sin tasa; no incluida' : 'monedas sin tasa; no incluidas'}.</small>}
            </div>
          </div>
        )}
      </section>

      <nav aria-label="Accesos principales" className="origin-dashboard__actions">
        {quickActions.map((action) => (
          <Link key={action.href} href={action.href}>{action.label}</Link>
        ))}
      </nav>

      <section aria-labelledby="attention-title" className="origin-dashboard__attention">
        <div className="origin-dashboard__section-heading">
          <div>
            <h2 id="attention-title">Lo que requiere atención</h2>
            <p>Alertas presupuestales y movimientos pendientes para que decidas qué hacer.</p>
          </div>
          <Link href="/revision" className="text-sm font-semibold text-ledger-green underline underline-offset-4">Ir a revisión</Link>
        </div>
        <div className="origin-dashboard__attention-list">
          {categoryHighlight && (
            <p className={categoryHighlight.remaining < 0 ? 'is-negative' : 'is-warning'}>
              <strong>{categoryHighlight.name}</strong>{' '}
              {categoryHighlight.remaining < 0
                ? 'superó el presupuesto por ' + formatCOP(Math.abs(categoryHighlight.remaining)) + '.'
                : 'lleva ' + categoryHighlight.percent.toFixed(0) + '% consumido; disponible ' + formatCOP(categoryHighlight.remaining) + '.'}
            </p>
          )}
          {accountHighlight && (
            <p className={accountHighlight.balance < 0 ? 'is-negative' : 'is-warning'}>
              <strong>{accountHighlight.name}</strong>{' '}
              {accountHighlight.balance < 0
                ? 'tiene un disponible calculado negativo de ' + formatCOP(Math.abs(accountHighlight.balance)) + '.'
                : 'conserva ' + (accountHighlight.percent ?? 0).toFixed(0) + '% del valor calculado antes de gastos (' + formatCOP(accountHighlight.balance) + ').'}
            </p>
          )}
          {pendingCount > 0 && (
            <p className="is-pending">
              <strong>{pendingCount} {pendingCount === 1 ? 'movimiento pendiente' : 'movimientos pendientes'}</strong>
              <span> · El conteo incluye todos los períodos.</span>
            </p>
          )}
          {!categoryHighlight && !accountHighlight && pendingCount === 0 && (
            <p className="is-clear">No hay alertas presupuestales ni movimientos pendientes por revisar.</p>
          )}
        </div>
      </section>

      <section aria-labelledby="destinations-title" className="origin-dashboard__destinations">
        <div className="origin-dashboard__section-heading">
          <div>
            <h2 id="destinations-title">Cuentas y bolsillos</h2>
            <p>Consulta cada destino, su categoría y el disponible presupuestal del período. Las categorías se asignan desde una transacción.</p>
          </div>
          <Link href={'/cuentas?month=' + selectedPeriod} className="text-sm font-semibold text-ledger-green underline underline-offset-4">Administrar cuentas</Link>
        </div>

        {dashboardDestinations.length > 0 ? (
          <ol className="origin-dashboard__connection-list">
            {dashboardDestinations.map((destination) => {
              const state = !destination.isActive
                ? 'Destino inactivo'
                : !destination.categoryName
                ? 'Sin categoría asignada'
                : !destination.hasBudget
                  ? 'Sin presupuesto del período'
                  : destination.hasActivity
                    ? 'Con movimientos'
                    : 'Sin movimientos'
              return (
                <li key={destination.id} className="origin-dashboard__connection-row">
                  <div className="origin-dashboard__place">
                    <span>{destination.isPocket ? 'Bolsillo' : 'Cuenta'}</span>
                    <strong>{destination.name}</strong>
                    {destination.isPocket && <small>{destination.accountName}</small>}
                  </div>
                  <span className="origin-dashboard__connector" aria-hidden="true">
                    <svg viewBox="0 0 48 12" fill="none"><path d="M1 6h42m0 0-5-5m5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                  <div className="origin-dashboard__assigned-category">
                    <span>Categoría</span>
                    <strong>{destination.categoryName ?? 'Sin categoría asignada'}</strong>
                    {!destination.categoryName && <small>Se asigna al registrar un ingreso.</small>}
                  </div>
                  <div className="origin-dashboard__destination-available">
                    <span>{destination.hasBudget ? 'Disponible presupuestal' : 'Estado del presupuesto'}</span>
                    <strong className={destination.available !== null && destination.available < 0 ? 'is-negative' : ''}>
                      {destination.available !== null ? formatCOP(destination.available) : 'Sin presupuesto'}
                    </strong>
                    {destination.yieldAmount !== 0 && <small>Incluye rendimiento diario estimado del período: {formatCOP(destination.yieldAmount)}</small>}
                  </div>
                  <div className="origin-dashboard__destination-state">
                    <span>{state}</span>
                    {!destination.categoryName && <Link href="/transacciones/nueva">Registrar ingreso</Link>}
                    {destination.categoryName && !destination.hasBudget && <Link href={'/presupuestos/categorias?month=' + selectedPeriod}>Asignar presupuesto</Link>}
                  </div>
                </li>
              )
            })}
          </ol>
        ) : (
          <div className="origin-dashboard__empty">
            <h3>Aún no tienes cuentas ni bolsillos registrados</h3>
            <p>Crea una cuenta para empezar a organizar tus movimientos y presupuestos.</p>
            <Link href={'/cuentas?month=' + selectedPeriod} className="btn btn-primary btn-sm mt-4">Crear cuenta</Link>
          </div>
        )}

        {foreignAccountRows.length > 0 && (
          <div className="origin-dashboard__foreign-accounts">
            <div className="origin-dashboard__section-heading">
              <div>
                <h3>Cuentas en otras monedas</h3>
                <p>Resultado calculado del período en la moneda de cada cuenta y su equivalente COP de referencia.</p>
              </div>
            </div>
            <ul className="origin-dashboard__foreign-list">
              {foreignAccountRows.map(({ account, balance, rate }) => (
                <li key={account.id} className="origin-dashboard__foreign-row">
                  <div><strong>{account.name}</strong><span>{account.currency_code}{account.category_id ? ' · ' + (categoryNameById.get(account.category_id) ?? 'Categoría') : ''}{!account.is_active ? ' · Inactiva' : ''}</span></div>
                  <div><small>Resultado del período · {account.currency_code}</small><strong>{formatMoney(balance, account.currency_code)}</strong></div>
                  <div><small>Equivalente estimado en COP</small><strong>{rate ? formatCOP(balance * rate.rateToCop) : 'Sin tasa disponible'}</strong>{rate && <small>1 {account.currency_code} = {formatCOP(rate.rateToCop)} · {rate.rateDate}</small>}</div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section aria-labelledby="category-budget-title" className="origin-dashboard__budget-section">
        <div className="origin-dashboard__section-heading">
          <div>
            <h2 id="category-budget-title">Presupuesto por categoría</h2>
            <p>El disponible de cada categoría suma las cuentas o bolsillos que tiene asignados.</p>
          </div>
          <Link href={'/presupuestos/categorias?month=' + selectedPeriod} className="text-sm font-semibold text-ledger-green underline underline-offset-4">Administrar presupuestos</Link>
        </div>
        <dl className="origin-dashboard__budget-totals">
          <div className="min-w-0"><dt className="text-xs text-ledger-muted">Categorías con actividad o presupuesto</dt><dd className="mt-1 text-base font-semibold tabular-nums text-ledger-text">{categoryBudgetsWithActivity.length}</dd></div>
          <SummaryStat label="Presupuesto total" value={categoryBudgetStats.total} />
          <SummaryStat label="Gastos en categoría" value={categoryBudgetStats.spent} />
          <SummaryStat label="Disponible agregado" value={categoryBudgetStats.available} />
        </dl>
        {categoryBudgetsWithActivity.length > 0 ? (
          <div className="origin-dashboard__budget-list">
            {categoryBudgetsWithActivity.map((budget) => (
              <BudgetCard
                key={budget.category_id}
                label={categoryNameById.get(budget.category_id) ?? 'Categoría'}
                spent={budget.spent}
                total={budget.budget}
                available={budget.available}
                alertThreshold={budget.alert_threshold_percent ? Number(budget.alert_threshold_percent) : undefined}
              >
                <BudgetMetric label="Asignado" value={budget.assigned} />
                <BudgetMetric label={budget.rollover < 0 ? 'Déficit anterior' : 'Sobrante anterior'} value={budget.rollover} />
                <BudgetMetric label="Transferencias netas" value={budget.transferMovement} />
                <BudgetMetric label="Rendimiento estimado" value={budget.yieldAmount} positive />
              </BudgetCard>
            ))}
          </div>
        ) : (
          <div className="origin-dashboard__empty">
            <h3>Aún no hay presupuestos por categoría para este período</h3>
            <p>Un ingreso confirmado puede asignar la categoría del destino; después puedes configurar el presupuesto mensual.</p>
            <Link href="/transacciones/nueva" className="btn btn-primary btn-sm mt-4">Registrar ingreso</Link>
          </div>
        )}
      </section>

      <section aria-labelledby="expense-charts-title" className="origin-dashboard__charts">
        <div className="origin-dashboard__section-heading">
          <div>
            <h2 id="expense-charts-title">Así se movió el período</h2>
            <p>Gastos confirmados en COP, organizados por día y categoría.</p>
          </div>
          <Link href={'/transacciones?period=' + selectedPeriod} className="text-sm font-semibold text-ledger-green underline underline-offset-4">Ver movimientos</Link>
        </div>
        {leadingExpense && (
          <p className="origin-dashboard__leading-expense">
            <strong>{leadingExpense.name}</strong> concentra {confirmedExpenseTotal > 0 ? Math.round(leadingExpense.value / confirmedExpenseTotal * 100) : 0}% de los gastos confirmados en categorías ({formatCOP(leadingExpense.value)}).
          </p>
        )}
        <div className="origin-dashboard__chart-grid">
          <ChartCard title="Ritmo diario" description="Gastos registrados por día." data={dailyExpenses} />
          <ChartCard title="Distribución por categoría" description="Participación de cada categoría en el gasto." data={categoryExpenses} variant="donut" />
        </div>
      </section>

      <details className="origin-dashboard__calculation">
        <summary>Cómo se calcula el resultado del período</summary>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-ledger-muted">
          El resultado es un cálculo del período que incluye movimientos confirmados, sobrantes anteriores, transferencias y rendimiento estimado. No es una conciliación bancaria ni reemplaza el disponible presupuestal de cada cuenta o bolsillo.
        </p>
        <dl className="origin-dashboard__calculation-grid">
          <SummaryStat label="Resultado calculado · COP" value={summary.balance} />
          <SummaryStat label="Ingresos confirmados" value={summary.totals.ingreso} />
          <SummaryStat label="Gastos confirmados" value={summary.totals.gasto} />
          <SummaryStat label="Sobrante o déficit anterior" value={summary.rolloverTotal} />
          <SummaryStat label="Rendimiento estimado" value={summary.totalYield} />
          <SummaryStat label="Inversiones registradas" value={summary.totals.inversion} />
          <SummaryStat label="Ahorro histórico registrado" value={summary.totals.ahorro} />
          <SummaryStat label="Transferencias registradas" value={summary.totals.transferencia} />
        </dl>
      </details>
    </main>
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
