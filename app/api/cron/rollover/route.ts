import { NextResponse, type NextRequest } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { hasValidCronAuthorization } from '@/lib/security/cron-auth'
import { todayInBogota } from '@/lib/date-utils'
import { calculateRollover } from '@/lib/finance/rollover'
import { calculateDailyYield } from '@/lib/yield-calculation'

const internalErrorResponse = () => NextResponse.json({ error: 'Internal server error' }, { status: 500 })
const databasePageSize = 500

async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown | null }>,
) {
  const rows: T[] = []
  for (let from = 0; ; from += databasePageSize) {
    const { data, error } = await fetchPage(from, from + databasePageSize - 1)
    if (error) return { data: null, error }
    rows.push(...(data ?? []))
    if (!data || data.length < databasePageSize) return { data: rows, error: null }
  }
}

function currentMonthStart() {
  return `${todayInBogota().slice(0, 7)}-01`
}

function previousMonthOf(dateStr: string) {
  const [year, month] = dateStr.split('-').map(Number)
  const prevMonth = month === 1 ? 12 : month - 1
  const prevYear = month === 1 ? year - 1 : year
  return `${prevYear}-${String(prevMonth).padStart(2, '0')}-01`
}

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) {
    return NextResponse.json({ error: 'Cron authentication unavailable' }, { status: 503 })
  }

  if (!hasValidCronAuthorization(request.headers.get('authorization'), cronSecret)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  const supabase = createServiceRoleClient()
  const currentMonth = currentMonthStart()
  const previousMonth = previousMonthOf(currentMonth)

  const [previousBudgetsResult, accountsResult, walletsResult, yieldConfigsResult, yieldRatesResult, currentReviewsResult] = await Promise.all([
    fetchAllPages((from, to) => supabase.from('wallet_budgets')
      .select('id, user_id, wallet_id, account_id, assigned_amount, total_budget, rollover_amount')
      .eq('period_month', previousMonth).order('id').range(from, to)),
    fetchAllPages((from, to) => supabase.from('accounts')
      .select('id, user_id, has_wallets, is_active, currency_code, category_id').order('id').range(from, to)),
    fetchAllPages((from, to) => supabase.from('wallets')
      .select('id, user_id, account_id, category_id').eq('is_active', true).order('id').range(from, to)),
    fetchAllPages((from, to) => supabase.from('yield_configs')
      .select('id, wallet_id, account_id, start_date, is_active').eq('is_active', true).order('id').range(from, to)),
    fetchAllPages((from, to) => supabase.from('yield_rates')
      .select('config_id, ea_percent, valid_from').order('valid_from').order('id').range(from, to)),
    fetchAllPages((from, to) => supabase.from('budget_rollover_reviews')
      .select('source_budget_id, user_id, wallet_id, account_id, category_id, status')
      .eq('target_period_month', currentMonth).order('source_budget_id').range(from, to)),
  ])

  const previousBudgetsData = previousBudgetsResult.data
  const accounts = accountsResult.data
  const wallets = walletsResult.data
  const yieldConfigs = yieldConfigsResult.data
  const yieldRates = yieldRatesResult.data
  const currentReviews = currentReviewsResult.data

  if ([previousBudgetsResult, accountsResult, walletsResult, yieldConfigsResult, yieldRatesResult, currentReviewsResult].some((result) => result.error)) {
    return internalErrorResponse()
  }

  const { data: rolloverCategories, error: rolloverCategoriesError } = await supabase.rpc('get_month_location_categories_for_rollover', {
    p_period_month: currentMonth,
  })
  if (rolloverCategoriesError) return internalErrorResponse()

  type RolloverBudget = {
    id: string
    user_id: string
    wallet_id: string | null
    account_id: string | null
    total_budget: number | null
    assigned_amount: number
    rollover_amount: number
  }
  const previousBudgets = [...(previousBudgetsData ?? [])] as RolloverBudget[]
  const existingBudgetKeys = new Set(
    previousBudgets.map((budget) => `${budget.user_id}:${budget.wallet_id ?? `account:${budget.account_id}`}`),
  )
  const destinations = [
    ...(accounts ?? [])
      .filter((account) => account.is_active && !account.has_wallets)
      .map((account) => ({ user_id: account.user_id, wallet_id: null, account_id: account.id })),
    ...(wallets ?? []).map((wallet) => ({ user_id: wallet.user_id, wallet_id: wallet.id, account_id: null })),
  ]
  const currencyByAccountId = new Map((accounts ?? []).map((account) => [account.id, account.currency_code]))
  const accountIdByWalletId = new Map((wallets ?? []).map((wallet) => [wallet.id, wallet.account_id]))
  const categoryIdByLocation = new Map((rolloverCategories ?? []).map((location) => [
    `${location.user_id}:${location.location_type}:${location.location_id}`,
    location.category_id,
  ]))

  for (const destination of destinations) {
    const key = `${destination.user_id}:${destination.wallet_id ?? `account:${destination.account_id}`}`
    if (existingBudgetKeys.has(key)) continue

    const { data: createdBudget, error: createBudgetError } = await supabase
      .from('wallet_budgets')
      .insert({
        user_id: destination.user_id,
        wallet_id: destination.wallet_id,
        account_id: destination.account_id,
        period_month: previousMonth,
        assigned_amount: 0,
        rollover_amount: 0,
      })
      .select('id, user_id, wallet_id, account_id, assigned_amount, total_budget, rollover_amount')
      .single()

    if (createBudgetError) {
      return internalErrorResponse()
    }
    previousBudgets.push(createdBudget as RolloverBudget)
    existingBudgetKeys.add(key)
  }

  const results: Array<{
    source_budget_id: string
    user_id: string
    wallet_id: string | null
    account_id: string | null
    rollover_amount: number
    category_id: string | null
    category_name: string | null
    category_status: 'assigned' | 'manual_selection_required'
    is_cop_budget: boolean
  }> = []
  type MonthlyMovement = {
    amount: number
    destination_amount: number | null
    type: string
    savings_operation: string | null
    occurred_at: string
    wallet_id: string | null
    account_id: string
    destination_wallet_id: string | null
    destination_account_id: string | null
  }
  const movementsByUser = new Map<string, MonthlyMovement[]>()
  for (const budget of previousBudgets ?? []) {
    if (!movementsByUser.has(budget.user_id)) {
      const movementResult = await fetchAllPages((from, to) => supabase
        .from('transactions')
        .select('amount, destination_amount, type, savings_operation, occurred_at, wallet_id, account_id, destination_wallet_id, destination_account_id')
        .eq('user_id', budget.user_id)
        .eq('month', previousMonth)
        .eq('status', 'confirmada')
        .order('id')
        .range(from, to))
      if (movementResult.error) return internalErrorResponse()
      movementsByUser.set(budget.user_id, (movementResult.data ?? []) as MonthlyMovement[])
    }
    const userMovements = movementsByUser.get(budget.user_id) ?? []
    const locationMovements = userMovements.filter((row) => budget.wallet_id
      ? row.wallet_id === budget.wallet_id
      : row.account_id === budget.account_id && !row.wallet_id)
    const transferRows = userMovements.filter((row) => row.type === 'Transferencia')

    const spent = locationMovements
      .filter((row) => row.type === 'Gasto')
      .reduce((sum, row) => sum + Number(row.amount), 0)
    const savingsNet = locationMovements
      .filter((row) => row.type === 'Ahorro')
      .reduce((sum, row) => sum + (row.savings_operation === 'ingreso' ? Number(row.amount) : -Number(row.amount)), 0)
    const transferOut = transferRows
      .filter((row) => budget.wallet_id ? row.wallet_id === budget.wallet_id : row.account_id === budget.account_id && !row.wallet_id)
      .reduce((sum, row) => sum + Number(row.amount), 0)
    const transferIn = transferRows
      .filter((row) => budget.wallet_id ? row.destination_wallet_id === budget.wallet_id : row.destination_account_id === budget.account_id && !row.destination_wallet_id)
      .reduce((sum, row) => sum + Number(row.destination_amount ?? row.amount), 0)
    const yieldConfig = (yieldConfigs ?? []).find((config) => budget.wallet_id
      ? config.wallet_id === budget.wallet_id
      : config.account_id === budget.account_id)
    const rates = yieldConfig
      ? (yieldRates ?? [])
          .filter((rate) => rate.config_id === yieldConfig.id)
          .map((rate) => ({ eaPercent: Number(rate.ea_percent), validFrom: rate.valid_from }))
      : []
    const yieldMovements = [
      ...locationMovements
        .filter((row) => row.type !== 'Transferencia')
        .map((row) => ({
          date: row.occurred_at,
          amount: row.type === 'Ingreso' || (row.type === 'Ahorro' && row.savings_operation === 'ingreso')
            ? Number(row.amount)
            : -Number(row.amount),
        })),
      ...transferRows
        .filter((row) => budget.wallet_id
          ? row.wallet_id === budget.wallet_id || row.destination_wallet_id === budget.wallet_id
          : row.account_id === budget.account_id && !row.wallet_id
            || row.destination_account_id === budget.account_id && !row.destination_wallet_id)
        .map((row) => ({
          date: row.occurred_at,
          amount: budget.wallet_id
            ? row.destination_wallet_id === budget.wallet_id
              ? Number(row.destination_amount ?? row.amount)
              : -Number(row.amount)
            : row.destination_account_id === budget.account_id && !row.destination_wallet_id
              ? Number(row.destination_amount ?? row.amount)
              : -Number(row.amount),
        })),
    ]
    const yieldAmount = yieldConfig
      ? calculateDailyYield({
          openingBalance: Number(budget.rollover_amount),
          periodStart: previousMonth,
          periodEnd: currentMonth,
          activationDate: yieldConfig.start_date,
          movements: yieldMovements,
          rates,
        })
      : 0
    const fundedAmount = Number(budget.total_budget ?? (Number(budget.assigned_amount) + Number(budget.rollover_amount)))
    const leftover = calculateRollover({ funded: fundedAmount, spent, savingsNet, transferIn, transferOut, yieldAmount })
    const budgetAccountId = budget.account_id ?? accountIdByWalletId.get(budget.wallet_id ?? '')
    const isCopBudget = budgetAccountId ? currencyByAccountId.get(budgetAccountId) === 'COP' : false
    const configuredCategoryId = budget.wallet_id
      ? categoryIdByLocation.get(`${budget.user_id}:wallet:${budget.wallet_id}`) ?? null
      : categoryIdByLocation.get(`${budget.user_id}:account:${budget.account_id ?? ''}`) ?? null
    const previousReview = (currentReviews ?? []).find((review) => review.source_budget_id === budget.id)
    const categoryId = configuredCategoryId ?? (previousReview?.status === 'assigned' ? previousReview.category_id : null)

    results.push({
      source_budget_id: budget.id,
      user_id: budget.user_id,
      wallet_id: budget.wallet_id,
      account_id: budget.account_id,
      rollover_amount: leftover,
      category_id: categoryId,
      category_name: null,
      category_status: categoryId ? 'assigned' : 'manual_selection_required',
      is_cop_budget: isCopBudget,
    })
  }

  const { error: rolloverError } = await supabase.rpc('apply_monthly_rollovers', {
    p_source_month: previousMonth,
    p_target_month: currentMonth,
    p_rollovers: results,
  })
  if (rolloverError) {
    return internalErrorResponse()
  }

  const categoryIds = Array.from(new Set(results.flatMap((result) => result.category_id ? [result.category_id] : [])))
  if (categoryIds.length > 0) {
    const { data: categories, error: categoriesError } = await supabase
      .from('categories')
      .select('id, name')
      .in('id', categoryIds)

    if (categoriesError) {
      return internalErrorResponse()
    }

    const categoryNames = new Map((categories ?? []).map((category) => [category.id, category.name]))
    for (const result of results) {
      result.category_name = result.category_id ? categoryNames.get(result.category_id) ?? null : null
    }
  }

  return NextResponse.json({
    ok: true,
    month: currentMonth,
    processed: results.length,
    categories_assigned: results.filter((result) => result.category_status === 'assigned').length,
    manual_selection_required: results.filter((result) => result.category_status === 'manual_selection_required').length,
  })
}
