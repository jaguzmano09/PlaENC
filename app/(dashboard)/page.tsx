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
import Link from 'next/link'
import DailyMovementChart from '@/components/dashboard/daily-movement-chart'
import AccountLedger from '@/components/dashboard/account-ledger'
import BudgetSpendingChart, { type BudgetSpendingCurrency } from '@/components/dashboard/budget-spending-chart'
import { FirstUseGuide } from '@/components/dashboard/FirstUseGuide'
import ChartContextLink from '@/components/dashboard/chart-context-link'
import { RecurringPaymentsSummary } from '@/components/dashboard/RecurringPaymentsSummary'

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
  searchParams: Promise<{ period?: string; chartCurrency?: string; guide?: string }>
}) {
  const filters = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const monthStart = periodToMonthStart(filters.period)
  const selectedPeriod = monthStart.slice(0, 7)
  const summaryPromise = getMonthSummary(supabase, monthStart)
  const categoryLocationBudgetsPromise = getCategoryLocationBudgets(supabase, monthStart, summaryPromise)
  const [
    { data: categoriesData, error: categoriesError },
    { data: walletsData, error: walletsError },
    { data: accountsData, error: accountsError },
    { data: foreignAccountsData, error: foreignAccountsError },
    { data: categoryBudgetsData, error: categoryBudgetsError },
    { data: walletBudgetsData, error: walletBudgetsError },
    { data: accountBudgetsData, error: accountBudgetsError },
    summary,
    pendingCount,
    locationBudgetsByCategory,
    monthlyLocationCategories,
    { data: firstConfirmedIncome, error: firstIncomeError },
    { data: firstConfirmedExpense, error: firstExpenseError },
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
    supabase.from('transactions').select('id').eq('status', 'confirmada').eq('type', 'Ingreso').limit(1).maybeSingle(),
    supabase.from('transactions').select('id').eq('status', 'confirmada').eq('type', 'Gasto').limit(1).maybeSingle(),
  ])

  if (categoriesError || walletsError || accountsError || foreignAccountsError || categoryBudgetsError || walletBudgetsError || accountBudgetsError) {
    throw new Error('Dashboard data could not be loaded')
  }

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
    return {
      currency,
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
  const dailyMovementSeries = Array.from(currencySummaries.entries()).map(([currency, currencySummary]) => {
    const totals = currencySummary.dailyFlowsByCurrency.get(currency) ?? new Map()
    return { currency, data: Array.from({ length: daysInSelectedPeriod }, (_, index) => {
      const name = String(index + 1).padStart(2, '0')
      return { name, ...(totals.get(`${selectedPeriod}-${name}`) ?? { expense: 0, income: 0, transferIn: 0, transferOut: 0 }) }
    }) }
  }).filter((series) => series.currency === 'COP' || series.data.some((day) => day.expense || day.income || day.transferIn || day.transferOut))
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
        const savingsNet = currencySummary?.savingsByWallet.get(wallet.id) ?? 0
        const transfers = currencySummary?.transferByWallet.get(wallet.id) ?? 0
        const yieldAmount = currencySummary?.yieldByWallet.get(wallet.id) ?? 0
        return { id: wallet.id, name: wallet.name, categoryId, category: categoryId ? categoryNameById.get(categoryId) ?? 'Categoría' : 'Sin categoría', budget, spent, available: budget - spent + savingsNet + transfers + yieldAmount, assigned: Number(row?.assigned_amount ?? 0), rollover: Number(row?.rollover_amount ?? 0), savingsNet, transfers, yieldAmount }
      })
      const row = currencySummary?.walletBudgets.find((candidate) => candidate.account_id === account.id)
      const budget = Number(row?.total_budget ?? Number(row?.assigned_amount ?? 0) + Number(row?.rollover_amount ?? 0))
      const accountSummary = currencySummary?.accountById.get(account.id)
      const categoryId = monthlyLocationCategories.get(`account:${account.id}`) ?? null
      const savingsNet = accountSummary?.savingsNet ?? 0
      const transfers = (accountSummary?.transferIn ?? 0) - (accountSummary?.transferOut ?? 0)
      const yieldAmount = currencySummary?.yieldByAccount.get(account.id) ?? 0
      return [{ id: account.id, name: account.name, categoryId, category: categoryId ? categoryNameById.get(categoryId) ?? 'Categoría' : 'Sin categoría', budget, spent: accountSummary?.gasto ?? 0, available: budget - (accountSummary?.gasto ?? 0) + savingsNet + transfers + yieldAmount, assigned: Number(row?.assigned_amount ?? 0), rollover: Number(row?.rollover_amount ?? 0), savingsNet, transfers, yieldAmount }]
    })
    const categories = groupCurrencyBudgetsByCategory(locations)
    const withAdjustments = categories.map((category) => {
      const sources = locations.filter((location) => (location.categoryId ?? 'unassigned') === category.id)
      return { ...category, adjustments: sources.reduce((totals, location) => ({ assigned: totals.assigned + location.assigned, rollover: totals.rollover + location.rollover, savingsNet: totals.savingsNet + location.savingsNet, transfers: totals.transfers + location.transfers, yieldAmount: totals.yieldAmount + location.yieldAmount }), { assigned: 0, rollover: 0, savingsNet: 0, transfers: 0, yieldAmount: 0 }) }
    })
    return { currency, budget: locations.reduce((sum, item) => sum + item.budget, 0), spent: locations.reduce((sum, item) => sum + item.spent, 0), available: locations.reduce((sum, item) => sum + item.available, 0), categories: withAdjustments }
  })
  const categoryBudgetsWithActivity = Array.from(locationBudgetsByCategory.entries())
    .filter(([, budget]) => budget.budget !== 0 || budget.spent !== 0 || budget.available !== 0)
    .map(([category_id, values]) => ({ category_id, ...values, alert_threshold_percent: categoryBudgetById.get(category_id)?.alert_threshold_percent ?? null }))
  const categoryHighlights = categoryBudgetsWithActivity.map((budget) => {
    const total = budget.spent + budget.available
    const spent = budget.spent
    return {
      id: budget.category_id,
      name: categoryNameById.get(budget.category_id) ?? 'Categoría',
      total,
      spent,
      remaining: budget.available,
      percent: total > 0 ? (spent / total) * 100 : 0,
      threshold: budget.alert_threshold_percent ?? 80,
    }
  })
  const categoryHighlight = categoryHighlights
    .filter((category) => category.remaining < 0 || (category.total > 0 && category.percent >= category.threshold))
    .sort((a, b) => {
      const aPriority = a.remaining < 0 ? 0 : 1
      const bPriority = b.remaining < 0 ? 0 : 1
      return aPriority - bPriority || b.percent - a.percent
    })[0]
  const accountHighlights = accountsWithMovement.map((account) => {
    const accountSummary = summary.accountById.get(account.id)
    const { balance, beforeOutflow: available } = getDashboardAccountAmounts(accountSummary)
    return {
      id: account.id,
      name: account.name,
      balance,
      percent: available > 0 ? (balance / available) * 100 : null,
    }
  })
  const flaggedAccounts = accountHighlights
    .filter((account) => account.balance < 0 || (account.percent !== null && account.percent <= 20))
    .sort((a, b) => {
      const aPriority = a.balance < 0 ? 0 : a.percent !== null && a.percent <= 20 ? 1 : 2
      const bPriority = b.balance < 0 ? 0 : b.percent !== null && b.percent <= 20 ? 1 : 2
      return aPriority - bPriority || (a.percent ?? 0) - (b.percent ?? 0)
    })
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
        hasPeriodAssignment: Number(budget?.assigned_amount ?? 0) !== 0,
        hasActivity: Boolean(accountSummary && (
          accountSummary.ingreso > 0 || accountSummary.gasto > 0 || accountSummary.ahorro !== 0
          || accountSummary.inversion > 0 || accountSummary.transferencia > 0
          || accountSummary.transferIn > 0 || accountSummary.transferOut > 0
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
        hasPeriodAssignment: Number(budget?.assigned_amount ?? 0) !== 0,
        hasActivity: summary.walletIdsWithMovement.has(wallet.id),
        isPocket: true,
        isActive: Boolean(accountActiveById.get(wallet.account_id) && wallet.is_active),
      }
    }),
  ]
  const chartDestination = (destination: typeof dashboardDestinations[number]) => ({
    id: destination.id,
    name: destination.name,
    accountName: destination.accountName,
    isPocket: destination.isPocket,
    isActive: destination.isActive,
    accountId: destination.accountId,
  })
  const unassignedDestinations = dashboardDestinations.filter((destination) => !destination.categoryId && destination.spent > 0)
  const spendingChartData = [
    ...categoryBudgetsWithActivity.map((budget) => ({
      id: budget.category_id,
      name: categoryNameById.get(budget.category_id) ?? 'Categoría',
      budget: dashboardDestinations.some((destination) => destination.categoryId === budget.category_id && destination.hasBudget) ? budget.budget : null,
      spendable: budget.spent + budget.available,
      spent: budget.spent,
      available: budget.available,
      alertThreshold: budget.alert_threshold_percent,
      adjustments: { assigned: budget.assigned, rollover: budget.rollover, savingsNet: budget.savingsNet, transfers: budget.transferMovement, yieldAmount: budget.yieldAmount },
      destinations: dashboardDestinations.filter((destination) => destination.categoryId === budget.category_id).map(chartDestination),
    })).sort((a, b) => b.spent - a.spent || (b.budget ?? 0) - (a.budget ?? 0)),
    ...(unassignedDestinations.length ? [{
      id: 'unassigned', name: 'Sin categoría asignada', budget: null, spendable: null, available: null, alertThreshold: null, adjustments: undefined,
      spent: unassignedDestinations.reduce((sum, destination) => sum + destination.spent, 0),
      destinations: unassignedDestinations.map(chartDestination),
    }] : []),
  ]
  const budgetChartCurrencies: BudgetSpendingCurrency[] = [
    { currency: 'COP', categories: spendingChartData },
    ...foreignBudgetSummaries.map((group) => ({
      currency: group.currency,
      categories: group.categories.map((category) => ({
        id: category.id,
        name: category.name,
        budget: category.budget,
        spendable: category.spent + category.available,
        spent: category.spent,
        available: category.available,
        adjustments: category.adjustments,
        destinations: category.locations.map((location) => {
          const wallet = allWallets.find((candidate) => candidate.id === location.id)
          const account = foreignAccounts.find((candidate) => candidate.id === (wallet?.account_id ?? location.id))
          return { id: location.id, name: location.name, accountName: account?.name ?? location.name, accountId: account?.id ?? location.id, isPocket: Boolean(wallet), isActive: Boolean(account?.is_active && (!wallet || wallet.is_active)) }
        }),
      })).sort((a, b) => b.spent - a.spent || b.budget - a.budget),
    })),
  ]
  const foreignAccountRows = foreignAccounts.map((account) => {
    const currencySummary = foreignSummaries.get(account.currency_code)
    const periodEntry = currencySummary?.accountById.get(account.id)
    const hasMovement = Boolean(periodEntry && (periodEntry.ingreso > 0 || periodEntry.gasto > 0 || periodEntry.ahorro !== 0 || periodEntry.inversion > 0 || periodEntry.transferencia > 0 || periodEntry.transferIn > 0 || periodEntry.transferOut > 0))
    const accountWalletIds = new Set(allWallets.filter((wallet) => wallet.account_id === account.id).map((wallet) => wallet.id))
    const hasAssignment = currencySummary?.walletBudgets.some((budget) => (budget.account_id === account.id || (budget.wallet_id && accountWalletIds.has(budget.wallet_id))) && Number(budget.assigned_amount ?? 0) !== 0) ?? false
    const activeThisPeriod = account.is_active && (hasMovement || hasAssignment)
    const categoryLabels = account.has_wallets
      ? allWallets.filter((wallet) => wallet.account_id === account.id).map((wallet) => monthlyLocationCategories.get(`wallet:${wallet.id}`)).filter((id): id is string => Boolean(id))
      : [monthlyLocationCategories.get(`account:${account.id}`)].filter((id): id is string => Boolean(id))
    const categoryLabel = Array.from(new Set(categoryLabels.map((id) => categoryNameById.get(id) ?? 'Categoría'))).join(', ') || null
    return {
    account: { ...account, category_id: categoryLabels[0] ?? null },
    activeThisPeriod,
    pockets: allWallets.filter((wallet) => wallet.account_id === account.id).map((wallet) => ({ id: wallet.id, name: wallet.name })),
    categoryLabel,
    balance: foreignSummaries.get(account.currency_code)?.accountById.get(account.id)?.balance ?? 0,
    rate: foreignCopRates[account.currency_code],
  }})
  const activityByCurrency = new Map(Array.from(currencySummaries.entries(), ([currency, currencySummary]) => {
    const currencyAccounts = currency === 'COP' ? allCopAccounts : foreignAccounts.filter((account) => account.currency_code === currency)
    const destinations: { category: string; name: string; rolloverOnly: boolean; rolloverAmount: number }[] = []
    for (const account of currencyAccounts) {
      const accountSummary = currencySummary.accountById.get(account.id)
      if (!account.has_wallets) {
        const movement = accountSummary && (accountSummary.ingreso !== 0 || accountSummary.gasto !== 0 || accountSummary.ahorro !== 0 || accountSummary.inversion !== 0 || accountSummary.transferIn !== 0 || accountSummary.transferOut !== 0 || accountSummary.transferencia !== 0)
        const budget = currencySummary.walletBudgets.find((item) => item.account_id === account.id && !item.wallet_id)
        const assigned = Number(budget?.assigned_amount ?? 0) !== 0
        const rollover = Number(budget?.rollover_amount ?? 0) !== 0
        if (movement || assigned || rollover) {
          const categoryId = monthlyLocationCategories.get(`account:${account.id}`)
          destinations.push({ category: categoryId ? categoryNameById.get(categoryId) ?? 'Categoría' : 'Sin categoría asignada', name: account.name, rolloverOnly: rollover && !movement && !assigned, rolloverAmount: Number(budget?.rollover_amount ?? 0) })
        }
      } else {
        for (const wallet of allWallets.filter((item) => item.account_id === account.id)) {
          const budget = currencySummary.walletBudgets.find((item) => item.wallet_id === wallet.id)
          const assigned = Number(budget?.assigned_amount ?? 0) !== 0
          const rollover = Number(budget?.rollover_amount ?? 0) !== 0
          const movement = currencySummary.walletIdsWithMovement.has(wallet.id)
          if (assigned || rollover || movement) {
            const categoryId = monthlyLocationCategories.get(`wallet:${wallet.id}`)
            destinations.push({ category: categoryId ? categoryNameById.get(categoryId) ?? 'Categoría' : 'Sin categoría asignada', name: `${account.name} / ${wallet.name}`, rolloverOnly: rollover && !assigned && !movement, rolloverAmount: Number(budget?.rollover_amount ?? 0) })
          }
        }
      }
    }
    return [currency, { destinations }] as const
  }))
  const renderActivity = (currency: string) => {
    const destinations = activityByCurrency.get(currency)?.destinations ?? []
    const groups = Array.from(new Set(destinations.map((destination) => destination.category))).map((category) => ({ category, destinations: destinations.filter((destination) => destination.category === category) }))
    const renderGroup = (group: typeof groups[number]) => <li key={group.category}><strong>{group.category}</strong>{group.destinations.map((destination) => <span key={destination.name}>{destination.name}{destination.rolloverOnly && <small> · {destination.rolloverAmount < 0 ? 'Déficit anterior' : 'Sobrante anterior'}</small>}</span>)}</li>
    return <div className="summary-activity"><h3>Actividad del período · {currency}</h3>{groups.length ? <><ul>{groups.slice(0, 2).map(renderGroup)}</ul>{groups.length > 2 && <details><summary>Ver {groups.length - 2} {groups.length - 2 === 1 ? 'categoría más' : 'categorías más'}</summary><ul>{groups.slice(2).map(renderGroup)}</ul></details>}</> : <p>Sin movimientos, asignaciones ni sobrante este período.</p>}<p className="summary-chart-hint">Compara lo disponible y lo gastado por categoría.</p><ChartContextLink currency={currency} period={selectedPeriod} /></div>
  }
  const chartCurrency = budgetChartCurrencies.some((group) => group.currency === filters.chartCurrency) ? filters.chartCurrency! : 'COP'
  const categoryDestinations = dashboardDestinations.filter((destination) => destination.categoryId === categoryHighlight?.id)
  const accountHighlight = flaggedAccounts.find((account) => {
    const destinations = dashboardDestinations.filter((destination) => destination.accountId === account.id)
    return !(categoryHighlight && destinations.length === 1 && destinations[0].categoryId === categoryHighlight.id)
  })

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

      {user && <FirstUseGuide
        userId={user.id}
        hasAccount={allCopAccounts.length + foreignAccounts.length > 0}
        pocketAccountId={[...(accountsData ?? []), ...(foreignAccountsData ?? [])].find(account => account.has_wallets && !(walletsData ?? []).some(wallet => wallet.account_id === account.id && wallet.is_active))?.id}
        hasIncome={!firstIncomeError && Boolean(firstConfirmedIncome)}
        hasExpense={Boolean(firstIncomeError || firstExpenseError || firstConfirmedExpense)}
        resumed={filters.guide === 'completed'}
      />}

      <nav aria-label="Accesos principales" className="origin-dashboard__actions">
        {quickActions.map((action) => (
          <Link key={action.href} href={action.href}>{action.label}</Link>
        ))}
      </nav>

      <section aria-label="Resumen financiero del período" className={`origin-dashboard__summary${foreignTotals.length ? " has-currencies" : ""}`}>
        <div className="origin-dashboard__available">
          <div>
            <h2 className="text-base font-semibold text-white">Disponible en tus presupuestos</h2>
            <p className="origin-dashboard__available-value">{formatCOP(categoryBudgetStats.available)}</p>
            <p className="mt-2 text-sm text-white/85">COP · {formatYearMonth(selectedPeriod)}</p>
            <p className="mt-2 text-sm leading-6 text-white/85">En cuentas y bolsillos con categoría asignada.</p>
            <p className="dashboard-daily-hint">Descubre cómo se movió tu dinero día a día.</p><ChartContextLink className="dashboard-daily-link" currency="COP" period={selectedPeriod} target="daily" />
          </div>
          <div className="dashboard-balance-equation" aria-label="Composición del disponible">
            <span>Presupuesto<strong>{formatCOP(categoryBudgetStats.total)}</strong></span>
            <span>− Gastos<strong>{formatCOP(categoryBudgetStats.spent)}</strong></span>
            <span>Ajustes netos<strong>{formatCOP(categoryBudgetStats.available - categoryBudgetStats.total + categoryBudgetStats.spent)}</strong></span>
          </div>
          <details className="dashboard-balance-explanation"><summary>¿Cómo se calcula?</summary><p>El presupuesto incluye lo asignado y el sobrante anterior. Se restan los gastos y se aplican ajustes como transferencias, ahorro y rendimiento estimado. El resultado no es un saldo bancario verificado.</p><a href="#dashboard-calculation">Ver el cálculo completo</a></details>
        </div>
        <div className="origin-dashboard__period-ledger origin-dashboard__income">
          <h2>Ingresos del mes</h2><p className="origin-dashboard__income-value">{formatCOP(summary.totals.ingreso)}</p><p className="origin-dashboard__income-note">COP · movimientos confirmados</p><p className="origin-dashboard__income-note">La parte asignada ya está incluida en tus presupuestos.</p>
          {renderActivity('COP')}
        </div>
          <div className="origin-dashboard__currencies">
            <div className="flex items-baseline justify-between gap-3">
              <h2>Otras monedas</h2>
              <span className="text-xs text-ledger-muted">{foreignTotals.length} {foreignTotals.length === 1 ? 'moneda' : 'monedas'}</span>
            </div>
            <p className="mt-1 text-xs leading-5 text-ledger-muted">{foreignTotals.length ? 'Resultado calculado de tus cuentas en moneda original.' : 'Aún no tienes cuentas en otras monedas.'}</p>
            <div className="mt-3 space-y-2">
              {foreignTotals.map((item) => (
                <div key={item.currency}>
                <div className="origin-dashboard__currency-row">
                  <div className="origin-dashboard__currency-description">
                    <span className="font-semibold text-ledger-text">{formatMoney(item.amount, item.currency)}</span>
                    {item.rate && <span className="block text-xs text-ledger-muted">1 {item.currency} = {formatCOP(item.rate.rateToCop)} · {item.rate.rateDate}</span>}
                    {!item.rate && <span className="block text-xs text-amber-800">Sin tasa de referencia disponible</span>}
                  </div>
                  <div className="origin-dashboard__currency-reference">{item.rate ? <><small>Referencia en COP</small>{formatCOP(item.amount * item.rate.rateToCop)}</> : '—'}</div>
                </div>
                {renderActivity(item.currency)}
                </div>
              ))}
            </div>
            {foreignTotals.length > 1 && <div className="origin-dashboard__currency-total">
              <span>Equivalente referencial en COP</span>
              <strong>{missingForeignRates === foreignTotals.length ? 'Sin tasas disponibles' : formatCOP(foreignTotalCop)}</strong>
              {missingForeignRates > 0 && <small>{missingForeignRates} {missingForeignRates === 1 ? 'moneda sin tasa; no incluida' : 'monedas sin tasa; no incluidas'}.</small>}
            </div>}
          </div>
      </section>

      <RecurringPaymentsSummary period={selectedPeriod} />

      <section aria-labelledby="attention-title" className="origin-dashboard__attention">
        <div className="origin-dashboard__section-heading">
          <h2 id="attention-title">Avisos para ti</h2>
        </div>
        <div className="origin-dashboard__attention-group origin-dashboard__attention-list">
          <p className="is-clear">Alertas de presupuestos y cuentas en COP para el período seleccionado.</p>
          {pendingCount > 0 && <p><strong>{pendingCount} {pendingCount === 1 ? 'movimiento pendiente de revisión' : 'movimientos pendientes de revisión'}</strong> · Incluye todos los períodos. <Link href="/revision" className="context-text-link">Ir a revisión</Link></p>}
          {categoryHighlight && (
            <p className={categoryHighlight.remaining < 0 ? 'is-negative' : 'is-warning'}>
              <strong>{categoryHighlight.name}</strong>{' '}
              {categoryHighlight.remaining < 0
                ? 'tiene un disponible negativo de ' + formatCOP(Math.abs(categoryHighlight.remaining)) + '.'
                : 'ha usado ' + categoryHighlight.percent.toFixed(0) + '% de sus recursos del período; disponible ' + formatCOP(categoryHighlight.remaining) + '.'}
              {categoryDestinations.length === 1 && <> {categoryDestinations[0].isPocket ? `${categoryDestinations[0].accountName} / ${categoryDestinations[0].name}.` : `${categoryDestinations[0].name}.`}</>}{' '}
              <Link href={`/presupuestos/categorias?month=${selectedPeriod}#categoria-${categoryHighlight.id}-cop`} className="context-text-link">Ver presupuesto</Link>
            </p>
          )}
          {accountHighlight && (
            <p className={accountHighlight.balance < 0 ? 'is-negative' : 'is-warning'}>
              <strong>{accountHighlight.name}</strong>{' '}
              {accountHighlight.balance < 0
                ? 'tiene un disponible calculado negativo de ' + formatCOP(Math.abs(accountHighlight.balance)) + '.'
                : 'conserva ' + (accountHighlight.percent ?? 0).toFixed(0) + '% del valor calculado antes de gastos (' + formatCOP(accountHighlight.balance) + ').'}{' '}
              <Link href="#destinations-title" className="context-text-link">Ver cuentas y bolsillos</Link>
            </p>
          )}
          {!pendingCount && !categoryHighlight && !accountHighlight && (
            <p className="is-clear">No hay alertas en COP ni movimientos pendientes de revisión.</p>
          )}
        </div>
      </section>

      <details key={chartCurrency} open aria-labelledby="expense-charts-title" className="origin-dashboard__charts dashboard-section">
        <summary className="origin-dashboard__section-heading">
          <div>
            <h2 id="expense-charts-title">Así se movió tu mes</h2>
            <p>Tus gastos frente al presupuesto y las cuentas o bolsillos que los respaldan. Cada moneda conserva su unidad.</p>
          </div>
          <Link href={'/transacciones?period=' + selectedPeriod} className="text-sm font-semibold text-ledger-green underline underline-offset-4">Ver movimientos</Link>
        <span className="context-chevron" aria-hidden="true" /></summary>
        <div className="dashboard-section__body">
        <div className="origin-dashboard__chart-grid">
          <DailyMovementChart series={dailyMovementSeries} />
          <BudgetSpendingChart key={chartCurrency} currencies={budgetChartCurrencies} period={selectedPeriod} initialCurrency={chartCurrency} />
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
              {foreignAccountRows.filter(({ activeThisPeriod }) => activeThisPeriod).map(({ account, balance, rate, categoryLabel, pockets }) => (
                <ForeignAccountCard key={account.id} id={account.id} name={account.name} currencyCode={account.currency_code} categoryName={categoryLabel} isActive={account.is_active} balance={balance} rate={rate} pockets={pockets} />
              ))}
              </ul>
              {foreignAccountRows.some(({ activeThisPeriod }) => !activeThisPeriod) && <details className="context-secondary-disclosure context-secondary-disclosure--quiet"><summary><span>Sin actividad este mes · {foreignAccountRows.filter(({ activeThisPeriod }) => !activeThisPeriod).length} {foreignAccountRows.filter(({ activeThisPeriod }) => !activeThisPeriod).length === 1 ? 'cuenta' : 'cuentas'}</span><span className="context-chevron" aria-hidden="true" /></summary><ul className="origin-dashboard__foreign-list px-3">{foreignAccountRows.filter(({ activeThisPeriod }) => !activeThisPeriod).map(({ account, balance, rate, categoryLabel, pockets }) => <ForeignAccountCard key={account.id} id={account.id} name={account.name} currencyCode={account.currency_code} categoryName={categoryLabel} isActive={account.is_active} balance={balance} rate={rate} pockets={pockets} />)}</ul></details>}
            </div>
          </details>
        )}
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
