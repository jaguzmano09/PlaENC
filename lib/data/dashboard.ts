import type { createClient } from '@/lib/supabase/server'
import { calculateDailyYield } from '../yield-calculation.ts'
import { todayInBogota } from '../date-utils.ts'
import { applyTransferDelta } from '../finance/transfer.ts'
import { calculateAvailableBalance } from '../finance/available.ts'
import { summarizeDashboardExpenses, summarizeDailyExpensesByCurrency, summarizeDailyFlowsByCurrency } from './dashboard-charts.ts'

type DashboardClient = Awaited<ReturnType<typeof createClient>>

type Totals = {
  ingreso: number
  gasto: number
  ahorro: number
  inversion: number
  transferencia: number
}

type AccountSummary = Totals & {
  savingsNet: number
  outflow: number
  transferIn: number
  transferOut: number
  rollover: number
  funded: number // Budget allocation for the period (assigned + rollover), fixed at month start
  balance: number
  yield: number
}

function getMonthRange(monthStart: string) {
  const [year, month] = monthStart.slice(0, 7).split('-')
  const nextMonth = month === '12' ? '01' : String(Number(month) + 1).padStart(2, '0')
  const nextYear = month === '12' ? String(Number(year) + 1) : year

  return {
    start: `${year}-${month}-01`,
    end: `${nextYear}-${nextMonth}-01`,
  }
}

function addOneDay(date: string) {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + 1)
  return value.toISOString().slice(0, 10)
}

function emptyTotals(): Totals {
  return { ingreso: 0, gasto: 0, ahorro: 0, inversion: 0, transferencia: 0 }
}

function emptyAccountSummary(): AccountSummary {
  return { ...emptyTotals(), savingsNet: 0, outflow: 0, transferIn: 0, transferOut: 0, rollover: 0, funded: 0, balance: 0, yield: 0 }
}

export async function getMonthSummary(supabase: DashboardClient, monthStart: string, currencyCode = 'COP') {
  const { start, end: monthEnd } = getMonthRange(monthStart)
  const today = todayInBogota()
  const end = monthStart.slice(0, 7) === today.slice(0, 7)
    ? (addOneDay(today) < monthEnd ? addOneDay(today) : monthEnd)
    : monthEnd
  const fetchTransactions = (from: number) => supabase
    .from('transactions')
    .select('type, savings_operation, amount, destination_amount, category_id, wallet_id, account_id, destination_account_id, destination_wallet_id, destination_category_id, occurred_at')
    .gte('occurred_at', start)
    .lt('occurred_at', end)
    .eq('status', 'confirmada')
    .order('id')
    .range(from, from + 499)
  const firstPage = await fetchTransactions(0)
  if (firstPage.error) throw firstPage.error
  const transactionPages = [firstPage.data ?? []]
  for (let from = 500; transactionPages.at(-1)!.length === 500; from += 500) {
    const page = await fetchTransactions(from)
    if (page.error) throw page.error
    transactionPages.push(page.data ?? [])
  }
  const transactions = transactionPages.flat()

  const [
    { data: accounts, error: accountsError },
    { data: accountBudgets, error: accountBudgetsError },
    { data: wallets, error: walletsError },
    { data: yieldConfigs, error: yieldConfigsError },
    { data: yieldRates, error: yieldRatesError },
  ] =
    await Promise.all([
      supabase.from('accounts').select('id, currency_code'),
      supabase
        .from('wallet_budgets')
        .select('account_id, wallet_id, assigned_amount, rollover_amount, total_budget')
        .eq('period_month', monthStart)
        .order('id')
        .range(0, 499),
      supabase.from('wallets').select('id, account_id'),
      supabase.from('yield_configs').select('id, account_id, wallet_id, start_date, is_active'),
      supabase.from('yield_rates').select('config_id, ea_percent, valid_from').order('valid_from'),
    ])

  if (accountsError) throw accountsError
  if (accountBudgetsError) throw accountBudgetsError
  if (walletsError) throw walletsError
  if (yieldConfigsError) throw yieldConfigsError
  if (yieldRatesError) throw yieldRatesError

  const budgetsByCurrency = [...(accountBudgets ?? [])]
  const queryBudgetPage = (from: number) => supabase.from('wallet_budgets').select('account_id, wallet_id, assigned_amount, rollover_amount, total_budget').eq('period_month', monthStart).order('id').range(from, from + 499)
  let budgetFrom = budgetsByCurrency.length
  let hasBudgetPage = budgetsByCurrency.length === 500
  while (hasBudgetPage) {
    const page = await queryBudgetPage(budgetFrom)
    if (page.error) throw page.error
    budgetsByCurrency.push(...(page.data ?? []))
    hasBudgetPage = (page.data ?? []).length === 500
    budgetFrom += 500
  }
  const totals = emptyTotals()
  let rolloverTotal = 0
  const gastoByCategory = new Map<string, number>()
  const gastoNormalByCategory = new Map<string, number>()
  const ahorroIngresoByCategory = new Map<string, number>()
  const ahorroRetiroByCategory = new Map<string, number>()
  const gastoByWallet = new Map<string, number>()
  const savingsByWallet = new Map<string, number>()
  const transferByWallet = new Map<string, number>()
  const balanceByWallet = new Map<string, number>()
  const walletIdsWithMovement = new Set<string>()
  const accountById = new Map<string, AccountSummary>()
  const yieldByWallet = new Map<string, number>()
  const yieldByAccount = new Map<string, number>()
  const accountIdByWalletId = new Map((wallets ?? []).map((wallet) => [wallet.id, wallet.account_id]))
  const currencyByAccountId = new Map((accounts ?? []).map((account) => [account.id, account.currency_code]))
  const dailyFlowsByCurrency = summarizeDailyFlowsByCurrency(transactions, currencyByAccountId)
  const dailyExpensesByCurrency = summarizeDailyExpensesByCurrency(
    transactions.map((transaction) => {
      const sourceCurrency = currencyByAccountId.get(transaction.account_id)
      const destinationCurrency = transaction.destination_account_id
        ? currencyByAccountId.get(transaction.destination_account_id)
        : undefined
      return {
        ...transaction,
        amount: transaction.type === 'Gasto' && destinationCurrency === currencyCode && sourceCurrency !== currencyCode
          ? transaction.destination_amount ?? transaction.amount
          : transaction.amount,
        account_id: transaction.type === 'Gasto' && destinationCurrency === currencyCode && sourceCurrency !== currencyCode
          ? transaction.destination_account_id!
          : transaction.account_id,
        currency_code: transaction.type === 'Gasto' && destinationCurrency === currencyCode && sourceCurrency !== currencyCode
          ? destinationCurrency
          : sourceCurrency ?? '',
      }
    }),
    currencyByAccountId,
  )

  for (const budget of budgetsByCurrency) {
    const accountId = budget.account_id ?? accountIdByWalletId.get(budget.wallet_id ?? '')
    if (!accountId || currencyByAccountId.get(accountId) !== currencyCode) continue

    const accountSummary = accountById.get(accountId) ?? emptyAccountSummary()
    accountSummary.rollover += Number(budget.rollover_amount)
    if (budget.wallet_id) {
      balanceByWallet.set(budget.wallet_id, (balanceByWallet.get(budget.wallet_id) ?? 0) + Number(budget.rollover_amount))
    }
    rolloverTotal += Number(budget.rollover_amount)
    // Use total_budget (assigned + rollover) as funded, per owner-confirmed semantics (D14, D17)
    const funded = Number(budget.total_budget ?? (Number(budget.assigned_amount) + Number(budget.rollover_amount)))
    accountSummary.funded += funded
    accountSummary.balance = calculateAvailableBalance({
      funded: accountSummary.funded,
      spent: accountSummary.outflow,
      savingsNet: accountSummary.savingsNet,
      transferIn: accountSummary.transferIn,
      transferOut: accountSummary.transferOut,
    })
    accountById.set(accountId, accountSummary)
  }

  for (const t of transactions) {
    const amount = Number(t.amount)
    const destinationAmount = Number(t.destination_amount ?? t.amount)
    const sourceIncluded = currencyByAccountId.get(t.account_id) === currencyCode
    const destinationIncluded = !!t.destination_account_id && currencyByAccountId.get(t.destination_account_id) === currencyCode
    if (!sourceIncluded && !destinationIncluded) continue
    const accountSummary = accountById.get(t.account_id) ?? emptyAccountSummary()

    if (sourceIncluded) switch (t.type) {
      case 'Ingreso': totals.ingreso += amount; break
      case 'Gasto': totals.gasto += amount; break
      case 'Ahorro': totals.ahorro += t.savings_operation === 'retiro' ? -amount : amount; break
      case 'Inversion': totals.inversion += amount; break
      case 'Transferencia': totals.transferencia += amount; break
    }
    if (!sourceIncluded && destinationIncluded && t.type === 'Transferencia') totals.transferencia += destinationAmount

    if (sourceIncluded) switch (t.type) {
      case 'Ingreso': accountSummary.ingreso += amount; break
      case 'Gasto': accountSummary.gasto += amount; accountSummary.outflow += amount; break
      case 'Ahorro': {
        const savingsAmount = t.savings_operation === 'retiro' ? -amount : amount
        accountSummary.ahorro += savingsAmount
        accountSummary.savingsNet += savingsAmount
        break
      }
      case 'Inversion': accountSummary.inversion += amount; accountSummary.outflow += amount; break
      case 'Transferencia': accountSummary.transferencia += amount; break
    }

    if (t.type === 'Transferencia' && t.destination_account_id && destinationIncluded) {
      const destinationSummary = t.destination_account_id === t.account_id
        ? accountSummary
        : accountById.get(t.destination_account_id) ?? emptyAccountSummary()
      destinationSummary.transferIn += destinationAmount
      destinationSummary.balance = calculateAvailableBalance({
        funded: destinationSummary.funded,
        spent: destinationSummary.outflow,
        savingsNet: destinationSummary.savingsNet,
        transferIn: destinationSummary.transferIn,
        transferOut: destinationSummary.transferOut,
      })
      accountById.set(t.destination_account_id, destinationSummary)
    }

    if (sourceIncluded) {
      if (t.type === 'Transferencia' && t.destination_account_id) accountSummary.transferOut += amount
      accountSummary.balance = calculateAvailableBalance({
        funded: accountSummary.funded,
        spent: accountSummary.outflow,
        savingsNet: accountSummary.savingsNet,
        transferIn: accountSummary.transferIn,
        transferOut: accountSummary.transferOut,
      })
      accountById.set(t.account_id, accountSummary)
    }

    if (sourceIncluded && t.category_id && (t.type === 'Gasto' || t.type === 'Ahorro')) {
      const categoryAmount = t.type === 'Ahorro' && t.savings_operation === 'ingreso'
        ? amount
        : -amount
      gastoByCategory.set(t.category_id, (gastoByCategory.get(t.category_id) ?? 0) + categoryAmount)
      if (t.type === 'Ahorro' && t.savings_operation === 'ingreso') {
        ahorroIngresoByCategory.set(t.category_id, (ahorroIngresoByCategory.get(t.category_id) ?? 0) + amount)
      }
      if (t.type === 'Ahorro' && t.savings_operation === 'retiro') {
        ahorroRetiroByCategory.set(t.category_id, (ahorroRetiroByCategory.get(t.category_id) ?? 0) + amount)
      }
      if (t.type === 'Gasto') {
        gastoNormalByCategory.set(t.category_id, (gastoNormalByCategory.get(t.category_id) ?? 0) + amount)
      }
    }
    if (t.type === 'Transferencia') {
      applyTransferDelta(gastoByCategory, sourceIncluded ? t.category_id : null, destinationIncluded ? t.destination_category_id : null, amount, destinationAmount)
      applyTransferDelta(transferByWallet, sourceIncluded ? t.wallet_id : null, destinationIncluded ? t.destination_wallet_id : null, amount, destinationAmount)
      applyTransferDelta(balanceByWallet, sourceIncluded ? t.wallet_id : null, destinationIncluded ? t.destination_wallet_id : null, amount, destinationAmount)
    }
    if (sourceIncluded && t.type === 'Gasto' && t.wallet_id) {
      gastoByWallet.set(t.wallet_id, (gastoByWallet.get(t.wallet_id) ?? 0) + amount)
    }
    if (sourceIncluded && t.wallet_id) {
      walletIdsWithMovement.add(t.wallet_id)
      if (t.type === 'Ahorro') {
        const savingsMovement = t.savings_operation === 'retiro' ? -amount : amount
        savingsByWallet.set(t.wallet_id, (savingsByWallet.get(t.wallet_id) ?? 0) + savingsMovement)
      }
      const walletMovement = t.type === 'Ingreso' || (t.type === 'Ahorro' && t.savings_operation === 'ingreso')
        ? amount
        : t.type === 'Gasto' || t.type === 'Inversion' || (t.type === 'Ahorro' && t.savings_operation === 'retiro')
          ? -amount
          : 0
      balanceByWallet.set(t.wallet_id, (balanceByWallet.get(t.wallet_id) ?? 0) + walletMovement)
    }
    if (destinationIncluded && t.type === 'Transferencia' && t.destination_wallet_id) {
      walletIdsWithMovement.add(t.destination_wallet_id)
    }
  }

  const ratesByConfig = new Map<string, { eaPercent: number; validFrom: string }[]>()
  for (const rate of yieldRates ?? []) {
    ratesByConfig.set(rate.config_id, [...(ratesByConfig.get(rate.config_id) ?? []), {
      eaPercent: Number(rate.ea_percent),
      validFrom: rate.valid_from,
    }])
  }
  for (const config of yieldConfigs ?? []) {
    if (!config.is_active) continue
    const targetId = config.wallet_id ?? config.account_id
    if (!targetId) continue
    const targetAccountId = config.account_id ?? accountIdByWalletId.get(config.wallet_id ?? '')
    if (!targetAccountId || currencyByAccountId.get(targetAccountId) !== currencyCode) continue
    const budget = budgetsByCurrency.find((row) =>
      config.wallet_id ? row.wallet_id === config.wallet_id : row.account_id === config.account_id,
    )
    const openingBalance = Number(budget?.rollover_amount ?? 0)
    const movements = transactions
      .filter((transaction) => config.wallet_id
        ? transaction.wallet_id === config.wallet_id || transaction.destination_wallet_id === config.wallet_id
        : transaction.account_id === config.account_id && !transaction.wallet_id
          || transaction.destination_account_id === config.account_id && !transaction.destination_wallet_id)
      .map((transaction) => ({
        date: transaction.occurred_at.slice(0, 10),
        amount: transaction.type === 'Transferencia'
          ? (config.wallet_id
            ? transaction.destination_wallet_id === config.wallet_id
            : transaction.destination_account_id === config.account_id && !transaction.destination_wallet_id)
            ? Number(transaction.destination_amount ?? transaction.amount)
            : -Number(transaction.amount)
          : transaction.type === 'Ingreso' || (transaction.type === 'Ahorro' && transaction.savings_operation === 'ingreso')
            ? Number(transaction.amount)
            : -Number(transaction.amount),
      }))
    const calculated = calculateDailyYield({
      openingBalance,
      periodStart: start,
      periodEnd: end,
      activationDate: config.start_date,
      movements,
      rates: ratesByConfig.get(config.id) ?? [],
    })
    if (config.wallet_id) {
      yieldByWallet.set(config.wallet_id, calculated)
      balanceByWallet.set(config.wallet_id, (balanceByWallet.get(config.wallet_id) ?? 0) + calculated)
      const accountId = accountIdByWalletId.get(config.wallet_id)
      if (accountId) {
        const accountSummary = accountById.get(accountId) ?? emptyAccountSummary()
        accountSummary.yield += calculated
        accountSummary.balance += calculated
        accountById.set(accountId, accountSummary)
      }
    } else if (config.account_id) {
      yieldByAccount.set(config.account_id, calculated)
      const accountSummary = accountById.get(config.account_id) ?? emptyAccountSummary()
      accountSummary.yield += calculated
      accountSummary.balance += calculated
      accountById.set(config.account_id, accountSummary)
    }
  }

  const totalYield = [...Array.from(yieldByWallet.values()), ...Array.from(yieldByAccount.values())].reduce((sum, value) => sum + value, 0)
  const netTransfers = Array.from(accountById.values()).reduce((net, account) => net + account.transferIn - account.transferOut, 0)
  const balance = totals.ingreso + totals.ahorro + rolloverTotal + totalYield - totals.gasto - totals.inversion + netTransfers
  const expenseCharts = summarizeDashboardExpenses(transactions, new Set((accounts ?? []).filter((account) => account.currency_code === currencyCode).map((account) => account.id)))
  return { totals, rolloverTotal, totalYield, yieldByWallet, yieldByAccount, balance, balanceByWallet, walletIdsWithMovement, gastoByCategory, gastoNormalByCategory, ahorroIngresoByCategory, ahorroRetiroByCategory, gastoByWallet, savingsByWallet, transferByWallet, accountById, expenseCharts, dailyExpensesByCurrency, dailyFlowsByCurrency, walletBudgets: budgetsByCurrency }
}

export async function getPendingReviewCount(supabase: DashboardClient) {
  const { count, error } = await supabase
    .from('transactions')
    .select('id', { count: 'exact', head: true })
    .in('status', ['pendiente_revision', 'duplicado'])

  if (error) throw error
  return count ?? 0
}
