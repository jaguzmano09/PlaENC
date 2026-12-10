type ChartTransaction = {
  type: string
  amount: number | string
  occurred_at: string
  account_id: string
  category_id: string | null
}

type CurrencyChartTransaction = ChartTransaction & { currency_code: string }

type FlowTransaction = ChartTransaction & {
  destination_amount: number | string | null
  destination_account_id: string | null
}

export type DailyFlow = { expense: number; income: number; transferIn: number; transferOut: number }

export function summarizeDailyFlowsByCurrency(transactions: FlowTransaction[], currencies: Map<string, string>) {
  const result = new Map<string, Map<string, DailyFlow>>()
  const add = (currency: string | undefined, date: string, key: keyof DailyFlow, amount: number) => {
    if (!currency || !Number.isFinite(amount) || amount <= 0) return
    const days = result.get(currency) ?? new Map<string, DailyFlow>()
    const day = days.get(date) ?? { expense: 0, income: 0, transferIn: 0, transferOut: 0 }
    day[key] += amount
    days.set(date, day)
    result.set(currency, days)
  }
  for (const transaction of transactions) {
    const date = transaction.occurred_at.slice(0, 10)
    const sourceCurrency = currencies.get(transaction.account_id)
    const destinationCurrency = transaction.destination_account_id ? currencies.get(transaction.destination_account_id) : undefined
    if (transaction.type === 'Gasto') add(sourceCurrency, date, 'expense', Number(transaction.amount))
    if (transaction.type === 'Ingreso') add(sourceCurrency, date, 'income', Number(transaction.amount))
    if (transaction.type === 'Transferencia') {
      add(sourceCurrency, date, 'transferOut', Number(transaction.amount))
      add(destinationCurrency, date, 'transferIn', Number(transaction.destination_amount ?? transaction.amount))
    }
  }
  return result
}

export function summarizeDashboardExpenses(transactions: ChartTransaction[], accountIds: Set<string>) {
  const daily = new Map<string, number>()
  const dailyCategories = new Map<string, Map<string, number>>()
  const categories = new Map<string, number>()
  for (const transaction of transactions) {
    if (transaction.type !== 'Gasto' || !accountIds.has(transaction.account_id)) continue
    const amount = Number(transaction.amount)
    const date = transaction.occurred_at.slice(0, 10)
    daily.set(date, (daily.get(date) ?? 0) + amount)
    const category = transaction.category_id ?? ''
    categories.set(category, (categories.get(category) ?? 0) + amount)
    const byCategory = dailyCategories.get(date) ?? new Map<string, number>()
    byCategory.set(category, (byCategory.get(category) ?? 0) + amount)
    dailyCategories.set(date, byCategory)
  }
  return { daily, dailyCategories, categories }
}

export function summarizeDailyExpensesByCurrency(transactions: CurrencyChartTransaction[], currencyByAccount: Map<string, string>) {
  const dailyByCurrency = new Map<string, Map<string, number>>()
  for (const transaction of transactions) {
    if (transaction.type !== 'Gasto' || currencyByAccount.get(transaction.account_id) !== transaction.currency_code) continue
    const daily = dailyByCurrency.get(transaction.currency_code) ?? new Map<string, number>()
    const date = transaction.occurred_at.slice(0, 10)
    daily.set(date, (daily.get(date) ?? 0) + Number(transaction.amount))
    dailyByCurrency.set(transaction.currency_code, daily)
  }
  return dailyByCurrency
}
