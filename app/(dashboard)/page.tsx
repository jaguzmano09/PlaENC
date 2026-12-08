import { ForeignAccountCard } from '@/components/dashboard/foreign-account-card'
import { CoffeeLandscapeArt } from '@/components/brand/CoffeeOriginArt'
import { createClient } from '@/lib/supabase/server'
import { getMonthSummary, getPendingReviewCount } from '@/lib/data/dashboard'
import { currentYearMonth, formatYearMonth, todayInBogota } from '@/lib/date-utils'
import { getCategoryLocationBudgets, getMonthLocationCategories } from '@/lib/data/category-location-budgets'
import { formatMoney } from '@/lib/finance/currency'
import { calculateAvailableBalance } from '@/lib/finance/available'
import { getDashboardAccountAmounts } from '@/lib/finance/dashboard-account'
import { getDailyCopReferenceRates } from '@/lib/finance/exchange-rates'
import { groupCurrencyBudgetsByCategory } from '@/lib/data/dashboard-currency-budgets'
import type { ReactNode } from 'react'
import Link from 'next/link'
import ChartCard from '@/components/ui/chart-card'
import AccountLedger from '@/components/dashboard/account-ledger'
import BudgetSpendingChart, { ForeignCurrencyBudgets } from '@/components/dashboard/budget-spending-chart'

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
    monthlyLocationCategories,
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
    getMonthLocationCategories(supabase, monthStart),
  ])

  const categories = categoriesData as DashboardCategory[] | null
  const categoryNameById = new Map((categories ?? []).map((category) => [category.id, category.name]))
  const allCopAccounts = (accountsData ?? []) as DashboardAccount[]
  const accounts = allCopAccounts.filter((account) => account.is_active)
  const foreignAccounts = (foreignAccountsData ?? []) as DashboardAccount[]
  const allWallets = (walletsData ?? []) as DashboardWallet[]
  const foreignCurrencies = Array.from(new Set(foreignAccounts.map((account) => account.currency_code)))
  const foreignSummaries = new Map(await Promise.all(foreignCurrencies.map(async (currency) => [currency, await getMonthSummary(supabase, monthStart, currency)] as const)))
  const currencySummaries = new Map<string, Awaited<typeof summaryPromise>>([['COP', summary], ...Array.from(foreignSummaries.entries())])
  const foreignCopRates = await getDailyCopReferenceRates(foreignCurrencies, todayInBogota())
  const foreignTotals = foreignCurrencies.map((currency) => {
    const currencyAccounts = foreignAccounts.filter((account) => account.currency_code === currency)
    const categories = Array.from(new Set(currencyAccounts.flatMap((account) => {
      if (!account.has_wallets) {
        const categoryId = monthlyLocationCategories.get(`account:${account.id}`)
        return [categoryId ? categoryNameById.get(categoryId) ?? 'Categoría' : 'Sin categoría asignada']
      }
      return allWallets.filter((wallet) => wallet.account_id === account.id).map((wallet) => {
        const categoryId = monthlyLocationCategories.get(`wallet:${wallet.id}`)
        return categoryId ? categoryNameById.get(categoryId) ?? 'Categoría' : 'Sin categoría asignada'
      })
    })))

    return {
      currency,
      accountCount: currencyAccounts.length,
      categories,
      amount: currencyAccounts.reduce(
        (total, account) => total + (foreignSummaries.get(currency)?.accountById.get(account.id)?.balance ?? 0), 0,
      ),
      rate: foreignCopRates[currency],
    }
  })
  const foreignTotalCop = foreignTotals.reduce((total, item) => total + (item.rate ? item.amount * item.rate.rateToCop : 0), 0)
  const missingForeignRates = foreignTotals.filter((item) => !item.rate).length
  const copAccountIds = new Set(allCopAccounts.map((account) => account.id))
  const accountActiveById = new Map(allCopAccounts.map((account) => [account.id, account.is_active]))
  const wallets = ((walletsData ?? []) as DashboardWallet[]).filter((wallet) => copAccountIds.has(wallet.account_id))
  const categoryBudgets = categoryBudgetsData as CategoryBudget[] | null
  const walletBudgets = walletBudgetsData as WalletBudget[] | null
  const accountBudgets = accountBudgetsData as AccountBudget[] | null
  const accountBudgetById = new Map((accountBudgets ?? []).map((budget) => [budget.account_id, budget]))
  const categoryBudgetById = new Map((categoryBudgets ?? []).map((budget) => [budget.category_id, budget]))

  const daysInSelectedPeriod = new Date(Number(selectedPeriod.slice(0, 4)), Number(selectedPeriod.slice(5, 7)), 0).getDate()
  const dailyTotals = new Map(Array.from(summary.expenseCharts.daily, ([date, value]) => [date.slice(8, 10), value]))
  const dailyAverage = Array.from(dailyTotals.values()).reduce((sum, value) => sum + value, 0) / daysInSelectedPeriod
  const dailyExpenses = Array.from({ length: daysInSelectedPeriod }, (_, index) => {
    const name = String(index + 1).padStart(2, '0')
    return { name, value: dailyTotals.get(name) ?? 0, average: dailyAverage }
  })
  const dailyExpenseSeries = Array.from(currencySummaries.entries()).map(([currency, currencySummary]) => {
    const totals = currencySummary.dailyExpensesByCurrency.get(currency) ?? new Map<string, number>()
    const average = Array.from(totals.values()).reduce((sum, value) => sum + value, 0) / daysInSelectedPeriod
    return {
      currency,
      color: currency === 'COP' ? '#4c6636' : ({ USD: '#8a5738', USDC: '#637b88' } as Record<string, string>)[currency] ?? '#a47838',
      data: Array.from({ length: daysInSelectedPeriod }, (_, index) => {
        const name = String(index + 1).padStart(2, '0')
        return { name, value: totals.get(`${selectedPeriod}-${name}`) ?? 0, average }
      }),
    }
  }).filter((series) => series.data.some((day) => day.value > 0) || series.currency === 'COP')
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
  const foreignBudgetSummaries = foreignCurrencies.map((currency) => {
    const accountsInCurrency = foreignAccounts.filter((account) => account.currency_code === currency)
    const accountIds = new Set(accountsInCurrency.map((account) => account.id))
    const currencyWallets = allWallets.filter((wallet) => accountIds.has(wallet.account_id))
    const locations = accountsInCurrency.flatMap((account) => {
      const currencySummary = foreignSummaries.get(currency)
      if (account.has_wallets) return currencyWallets.filter((wallet) => wallet.account_id === account.id).map((wallet) => {
        const row = currencySummary?.walletBudgets.find((candidate) => candidate.wallet_id === wallet.id)
        const budget = Number(row?.total_budget ?? Number(row?.assigned_amount ?? 0) + Number(row?.rollover_amount ?? 0))
        const spent = currencySummary?.gastoByWallet.get(wallet.id) ?? 0
        const categoryId = monthlyLocationCategories.get(`wallet:${wallet.id}`) ?? null
        return { id: wallet.id, name: wallet.name, categoryId, category: categoryId ? categoryNameById.get(categoryId) ?? 'Categoría' : 'Sin categoría', budget, spent, available: budget - spent + (currencySummary?.savingsByWallet.get(wallet.id) ?? 0) + (currencySummary?.transferByWallet.get(wallet.id) ?? 0) + (currencySummary?.yieldByWallet.get(wallet.id) ?? 0) }
      })
      const row = currencySummary?.walletBudgets.find((candidate) => candidate.account_id === account.id)
      const budget = Number(row?.total_budget ?? Number(row?.assigned_amount ?? 0) + Number(row?.rollover_amount ?? 0))
      const accountSummary = currencySummary?.accountById.get(account.id)
      const categoryId = monthlyLocationCategories.get(`account:${account.id}`) ?? null
      return [{ id: account.id, name: account.name, categoryId, category: categoryId ? categoryNameById.get(categoryId) ?? 'Categoría' : 'Sin categoría', budget, spent: accountSummary?.gasto ?? 0, available: budget - (accountSummary?.gasto ?? 0) + (accountSummary?.savingsNet ?? 0) + (accountSummary?.transferIn ?? 0) - (accountSummary?.transferOut ?? 0) + (currencySummary?.yieldByAccount.get(account.id) ?? 0) }]
    })
    const categories = groupCurrencyBudgetsByCategory(locations)
    return { currency, budget: locations.reduce((sum, item) => sum + item.budget, 0), spent: locations.reduce((sum, item) => sum + item.spent, 0), available: locations.reduce((sum, item) => sum + item.available, 0), categories }
  }).filter((item) => item.budget !== 0 || item.spent !== 0 || item.available !== 0)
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
    { href: '/transacciones/nueva', label: 'Registrar movimiento' },
    { href: '/transacciones/ocr', label: 'Registrar factura' },
    { href: `/transacciones?period=${selectedPeriod}`, label: 'Ver movimientos' },
    { href: `/presupuestos/categorias?month=${selectedPeriod}`, label: `Presupuestos · ${categoryBudgetsWithActivity.length}` },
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
        accountId: account.id,
        categoryId: monthlyLocationCategories.get(`account:${account.id}`) ?? null,
        name: account.name,
        accountName: account.name,
        categoryName: monthlyLocationCategories.get(`account:${account.id}`) ? categoryNameById.get(monthlyLocationCategories.get(`account:${account.id}`)!) ?? 'Categoría' : null,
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
        accountId: wallet.account_id,
        categoryId: monthlyLocationCategories.get(`wallet:${wallet.id}`) ?? null,
        name: wallet.name,
        accountName: wallet.accounts?.name ?? 'Cuenta',
        categoryName: monthlyLocationCategories.get(`wallet:${wallet.id}`) ? categoryNameById.get(monthlyLocationCategories.get(`wallet:${wallet.id}`)!) ?? 'Categoría' : null,
        available: hasBudget ? available : null,
        assigned: Number(budget?.assigned_amount ?? 0),
        rollover: Number(budget?.rollover_amount ?? 0),
        spent,
        yieldAmount,
        hasBudget,
        hasActivity: summary.walletIdsWithMovement.has(wallet.id),
        isPocket: true,
        isActive: Boolean(accountActiveById.get(wallet.account_id) && wallet.is_active),
      }
    }),
  ]
  const chartDestination = (destination: typeof dashboardDestinations[number]) => ({
    id: destination.id,
    name: (destination.isPocket ? `${destination.accountName} / ${destination.name}` : destination.name) + (!destination.isActive ? ' · Inactivo' : ''),
    spent: destination.spent,
    available: destination.available,
  })
  const unassignedDestinations = dashboardDestinations.filter((destination) => !destination.categoryId && destination.spent > 0)
  const spendingChartData = [
    ...categoryBudgetsWithActivity.map((budget) => ({
      id: budget.category_id,
      name: categoryNameById.get(budget.category_id) ?? 'Categoría',
      budget: dashboardDestinations.some((destination) => destination.categoryId === budget.category_id && destination.hasBudget) ? budget.budget : null,
      spent: budget.spent,
      available: budget.available,
      destinations: dashboardDestinations.filter((destination) => destination.categoryId === budget.category_id).map(chartDestination),
    })).sort((a, b) => b.spent - a.spent || (b.budget ?? 0) - (a.budget ?? 0)),
    ...(unassignedDestinations.length ? [{
      id: 'unassigned', name: 'Sin categoría asignada', budget: null, available: null,
      spent: unassignedDestinations.reduce((sum, destination) => sum + destination.spent, 0),
      destinations: unassignedDestinations.map(chartDestination),
    }] : []),
  ]
  const activePeriodDestinations = dashboardDestinations
    .filter((destination) => destination.isActive && (destination.hasActivity || destination.hasBudget))
    .sort((a, b) => Number(b.hasActivity) - Number(a.hasActivity)
      || Number(b.hasBudget) - Number(a.hasBudget)
      || (b.available ?? -Infinity) - (a.available ?? -Infinity))
  const foreignAccountRows = foreignAccounts.map((account) => {
    const categoryLabels = account.has_wallets
      ? allWallets.filter((wallet) => wallet.account_id === account.id).map((wallet) => monthlyLocationCategories.get(`wallet:${wallet.id}`)).filter((id): id is string => Boolean(id))
      : [monthlyLocationCategories.get(`account:${account.id}`)].filter((id): id is string => Boolean(id))
    const categoryLabel = Array.from(new Set(categoryLabels.map((id) => categoryNameById.get(id) ?? 'Categoría'))).join(', ') || null
    return {
    account: { ...account, category_id: categoryLabels[0] ?? null },
    categoryLabel,
    balance: foreignSummaries.get(account.currency_code)?.accountById.get(account.id)?.balance ?? 0,
    rate: foreignCopRates[account.currency_code],
  }})

  return (
    <div className="origin-dashboard">
      <header className="origin-dashboard__masthead flex flex-wrap items-end justify-between gap-6">
        <div className="dashboard-heading-copy">
          <h1 className="font-serif text-3xl leading-tight tracking-tight text-ledger-text sm:text-4xl">Tu dinero, en contexto</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-ledger-muted">
            {formatYearMonth(selectedPeriod)} · Una mirada a tus gastos y al lugar de tu dinero.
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
        </div>
        <div className="dashboard-coffee-scene" aria-hidden="true"><CoffeeLandscapeArt variant="finca" /></div>
      </header>

      <nav aria-label="Accesos principales" className="origin-dashboard__actions">
        {quickActions.map((action) => (
          <Link key={action.href} href={action.href}>{action.label}</Link>
        ))}
      </nav>

      <section aria-label="Resumen financiero del período" className={`origin-dashboard__summary${foreignTotals.length ? " has-currencies" : ""}`}>
        <div className="origin-dashboard__available">
          <div>
            <h2 className="text-base font-semibold text-white">Lo que queda en tus presupuestos</h2>
            <p className="origin-dashboard__available-value">{formatCOP(categoryBudgetStats.available)}</p>
            <p className="mt-2 text-sm text-white/85">COP · {formatYearMonth(selectedPeriod)}</p>
          </div>
          <div className="dashboard-balance-equation" aria-label="Composición del disponible">
            <span>Presupuesto<strong>{formatCOP(categoryBudgetStats.total)}</strong></span>
            <span>− Gastos<strong>{formatCOP(categoryBudgetStats.spent)}</strong></span>
            <span>+ Ajustes netos<strong>{formatCOP(categoryBudgetStats.available - categoryBudgetStats.total + categoryBudgetStats.spent)}</strong></span>
          </div>
          <p className="max-w-sm text-sm leading-6 text-white/80">
            Los ajustes incluyen transferencias, ahorro y rendimiento estimado. No es un saldo bancario verificado.
          </p>
        </div>
        <dl className="origin-dashboard__period-ledger">
          <div><dt>Ingresos confirmados · COP</dt><dd>{formatCOP(summary.totals.ingreso)}</dd></div>
          <div><dt>Categorías con actividad o presupuesto</dt><dd>{categoryBudgetsWithActivity.length}</dd></div>
          <div className="origin-dashboard__period-note"><dt>¿Cómo leer este resumen?</dt><dd>El disponible reúne tus cuentas y bolsillos COP con categoría. El presupuesto incluye la asignación y el sobrante anterior. Los ingresos son movimientos del mes; no se suman otra vez al disponible. <a href="#dashboard-calculation">Ver el cálculo completo</a></dd></div>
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
                    <span className="origin-dashboard__currency-categories">
                      {item.accountCount} {item.accountCount === 1 ? 'cuenta' : 'cuentas'} · {item.categories.length === 1 ? 'Categoría: ' : 'Categorías: '}{item.categories.join(' · ')}
                    </span>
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

      {activePeriodDestinations.length > 0 && (
        <section aria-labelledby="active-destinations-title" className="origin-dashboard__active-destinations">
          <div className="origin-dashboard__section-heading">
            <div>
              <h2 id="active-destinations-title">Dónde se movió tu dinero</h2>
              <p>Cuentas y bolsillos activos con movimientos o presupuesto en este período.</p>
            </div>
            <a href="#destinations-title" className="context-text-link">Ver todos</a>
          </div>
          <ul className="origin-dashboard__active-list">
            {activePeriodDestinations.slice(0, 3).map((destination) => (
              <li key={destination.id}>
                <span><strong>{destination.isPocket ? destination.accountName + ' / ' + destination.name : destination.name}</strong><small>{destination.categoryName ?? 'Sin categoría asignada'} · {destination.hasActivity ? 'Con movimientos' : 'Con presupuesto'}</small></span>
                <span className="origin-dashboard__active-amount"><small>Disponible presupuestal</small><strong>{destination.available === null ? 'Sin presupuesto' : formatCOP(destination.available)}</strong></span>
              </li>
            ))}
          </ul>
          {activePeriodDestinations.length > 3 && <p className="context-helper mt-3">{activePeriodDestinations.length - 3} destinos más en el detalle de cuentas y bolsillos.</p>}
        </section>
      )}

      <section aria-labelledby="attention-title" className="origin-dashboard__attention">
        <div className="origin-dashboard__section-heading">
          <div>
            <h2 id="attention-title">Lo que requiere atención</h2>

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

      <details open aria-labelledby="expense-charts-title" className="origin-dashboard__charts dashboard-section">
        <summary className="origin-dashboard__section-heading">
          <div>
            <h2 id="expense-charts-title">Así se movió tu mes</h2>
            <p>Tus gastos frente al presupuesto y las cuentas o bolsillos que los respaldan. COP · Período seleccionado.</p>
          </div>
          <Link href={'/transacciones?period=' + selectedPeriod} className="text-sm font-semibold text-ledger-green underline underline-offset-4">Ver movimientos</Link>
        <span className="context-chevron" aria-hidden="true" /></summary>
        <div className="dashboard-section__body">
        <div className="origin-dashboard__chart-grid">
          <ChartCard title="Ritmo diario" description="Gastos confirmados por moneda. Cada moneda conserva sus propios importes y escala; los pilares comparten los días, no una unidad monetaria." data={dailyExpenseSeries.some((series) => series.data.some((day) => day.value > 0)) ? dailyExpenses : []} currencySeries={dailyExpenseSeries} />
          <BudgetSpendingChart categories={spendingChartData} />
        </div>
      </div></details>


      <div className="context-collections">
      <details open aria-labelledby="destinations-title" className="origin-dashboard__destinations dashboard-section">
        <summary className="origin-dashboard__section-heading">
          <div><p className="context-kicker">01 / Dónde está asignado</p><h2 id="destinations-title">Cuentas y bolsillos</h2><p>Abre una cuenta para seguir el recorrido de tu dinero.</p></div>
          <Link href={'/cuentas?month=' + selectedPeriod} className="context-text-link">Administrar →</Link>
        <span className="context-chevron" aria-hidden="true" /></summary>
        <div className="dashboard-section__body">
        {allCopAccounts.length ? <AccountLedger accounts={allCopAccounts} destinations={dashboardDestinations} period={selectedPeriod} /> : (
          <div className="origin-dashboard__empty"><h3>Aún no hay cuentas en COP</h3><p>Crea una cuenta en pesos y, si lo necesitas, separa su dinero en bolsillos.</p><Link href={'/cuentas?month=' + selectedPeriod} className="btn btn-primary btn-sm mt-4">Crear cuenta</Link></div>
        )}
        {foreignAccountRows.length > 0 && (
          <details open className="context-secondary-disclosure origin-dashboard__foreign-accounts">
            <summary aria-controls="foreign-account-list">
              <span className="foreign-accounts__mark" aria-hidden="true">
                <svg viewBox="0 0 40 40" fill="none">
                  <circle cx="14" cy="15" r="8.5" />
                  <circle cx="26" cy="25" r="8.5" />
                  <path d="M14 10.5v9m-2.7-6.6h3.2a1.8 1.8 0 0 1 0 3.6h-3.2m17 5v9m-2.7-6.6h3.2a1.8 1.8 0 0 1 0 3.6h-3.2" />
                  <path d="M20 8.5h7.5m0 0-2.4-2.4m2.4 2.4-2.4 2.4M20 31.5h-7.5m0 0 2.4-2.4m-2.4 2.4 2.4 2.4" />
                </svg>
              </span>
              <span className="foreign-accounts__title">
                <strong>Cuentas en otras monedas</strong>
                <small>Saldos originales y su referencia aproximada en COP</small>
              </span>
              <span className="foreign-accounts__count">{foreignAccountRows.length} {foreignAccountRows.length === 1 ? 'cuenta' : 'cuentas'}</span>
              <span className="context-chevron" aria-hidden="true" />
            </summary>
            <div id="foreign-account-list" className="foreign-accounts__content">
              <p className="context-helper">El saldo corresponde al período seleccionado. La conversión a COP usa una tasa diaria de referencia y es estimada.</p>
              <ul className="origin-dashboard__foreign-list">
              {foreignAccountRows.map(({ account, balance, rate, categoryLabel }) => (
                <ForeignAccountCard key={account.id} name={account.name} currencyCode={account.currency_code} categoryName={categoryLabel} isActive={account.is_active} balance={balance} rate={rate} />
              ))}
              </ul>
            </div>
          </details>
        )}
      </div></details>

      <details open aria-labelledby="category-budget-title" className="origin-dashboard__budget-section dashboard-section">
        <summary className="origin-dashboard__section-heading">
          <div>
            <p className="context-kicker">02 / Cómo va lo planeado</p>
            <h2 id="category-budget-title">Presupuestos por categoría</h2>
            <p>Consumo a la vista. Su composición, al desplegar.</p>
          </div>
          <Link href={'/presupuestos/categorias?month=' + selectedPeriod} className="context-text-link">Administrar →</Link>
        <span className="context-chevron" aria-hidden="true" /></summary>
        <div className="dashboard-section__body">
        <p className="context-collection-caption"><span>{categoryBudgetsWithActivity.length} categorías con actividad o presupuesto</span><span>COP · Mes seleccionado</span></p>
        {categoryBudgetsWithActivity.length > 0 ? (
          <div className="origin-dashboard__budget-list">
            {[...categoryBudgetsWithActivity].sort((a, b) => {
              const priority = (item: typeof a) => item.available < 0 ? 0 : item.budget > 0 && item.spent / item.budget * 100 >= Number(item.alert_threshold_percent ?? 80) ? 1 : 2
              return priority(a) - priority(b) || (categoryNameById.get(a.category_id) ?? '').localeCompare(categoryNameById.get(b.category_id) ?? '', 'es-CO')
            }).map((budget) => (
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
                <div className="context-category-sources"><dt>Destinos de esta categoría</dt><dd><ul>{dashboardDestinations.filter((destination) => destination.categoryId === budget.category_id).sort((a, b) => Number(b.isActive && b.hasActivity) - Number(a.isActive && a.hasActivity) || Number(b.isActive && b.hasBudget) - Number(a.isActive && a.hasBudget) || Number(b.hasActivity) - Number(a.hasActivity)).map((destination) => <li key={destination.id}><span>{destination.isPocket ? `${destination.accountName} / ${destination.name}` : destination.name}{!destination.isActive && ' · Inactivo'}</span><span>{destination.available === null ? 'Sin presupuesto' : formatCOP(destination.available)}</span></li>)}</ul></dd></div>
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
        <ForeignCurrencyBudgets currencyBudgets={foreignBudgetSummaries} />
      </div></details>

      </div>

      <details id="dashboard-calculation" className="origin-dashboard__calculation">
        <summary>Cómo se calcula el resultado del período</summary>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-ledger-muted">El disponible presupuestal suma los destinos COP con categoría asignada, incluidos los inactivos con histórico del período. Las categorías agrupan esos mismos destinos: no son dinero adicional.</p>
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
    <details className={`context-budget${isOverBudget ? ' is-over-budget' : isOverThreshold ? ' is-near-limit' : ''}`}>
      <summary>
        <span className="context-budget__identity"><strong>{label}</strong><span>{isOverBudget ? 'Presupuesto superado' : isOverThreshold ? `Umbral del ${alertThreshold}% alcanzado` : `${rawPercent.toFixed(0)}% utilizado`}</span></span>
        <span className="context-budget__meter"><span className="context-meter" aria-hidden="true"><span className={tone} style={{ width: `${percent}%` }} /></span><small>{formatCOP(spent)} de {formatCOP(total)}</small></span>
        <span className={`context-budget__amount${isOverBudget ? ' is-negative' : ''}`}><small>Disponible</small><strong>{formatCOP(available)}</strong></span>
        <span className="context-chevron" aria-hidden="true" />
      </summary>
      <div className="context-budget__body">
        <p className="context-helper">{rawPercent.toFixed(0)}% utilizado · {formatCOP(spent)} de {formatCOP(total)}{sublabel ? ` · Cuenta: ${sublabel}` : ''}</p>
        <dl className="context-facts">{children}</dl>
      </div>
    </details>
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
