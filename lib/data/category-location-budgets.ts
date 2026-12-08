import type { createClient } from '@/lib/supabase/server'
import { calculateAvailableBalance } from '../finance/available.ts'

type SupabaseClient = Awaited<ReturnType<typeof createClient>>

type MonthSummary = {
  accountById: Map<string, { gasto: number; savingsNet: number; transferIn: number; transferOut: number }>
  gastoByWallet: Map<string, number>
  savingsByWallet: Map<string, number>
  transferByWallet: Map<string, number>
  yieldByWallet: Map<string, number>
  yieldByAccount: Map<string, number>
}

export type CategoryLocationBudget = {
  assigned: number
  rollover: number
  budget: number
  spent: number
  savingsNet: number
  transferMovement: number
  yieldAmount: number
  available: number
  locations: number
}

export async function getMonthLocationCategories(supabase: SupabaseClient, periodMonth: string) {
  const { data, error } = await supabase.rpc('get_month_location_categories', { p_period_month: periodMonth })
  if (error) throw error
  return new Map((data ?? []).map((location) => [`${location.location_type}:${location.location_id}`, location.category_id]))
}

/** Derives category totals from the account/pocket budgets that actually hold the allocation. */
export async function getCategoryLocationBudgets(
  supabase: SupabaseClient,
  periodMonth: string,
  summaryPromise: Promise<MonthSummary>,
  currencyCode = 'COP',
) {
  const [{ data: accounts, error: accountsError }, { data: wallets, error: walletsError }, { data: budgets, error: budgetsError }, categoryByLocation, summary] = await Promise.all([
    supabase.from('accounts').select('id, category_id, has_wallets, currency_code'),
    supabase.from('wallets').select('id, category_id, account_id'),
    supabase.from('wallet_budgets').select('wallet_id, account_id, assigned_amount, rollover_amount, total_budget').eq('period_month', periodMonth),
    getMonthLocationCategories(supabase, periodMonth),
    summaryPromise,
  ])

  if (accountsError) throw accountsError
  if (walletsError) throw walletsError
  if (budgetsError) throw budgetsError

  const budgetByTarget = new Map((budgets ?? []).map((budget) => [
    `${budget.wallet_id ? 'wallet' : 'account'}:${budget.wallet_id ?? budget.account_id}`,
    budget,
  ]))
  const byCategory = new Map<string, CategoryLocationBudget>()
  const accountIds = new Set((accounts ?? []).filter((account) => account.currency_code === currencyCode).map((account) => account.id))
  const addLocation = (
    categoryId: string | null,
    key: string,
    spent: number,
    savingsNet: number,
    transferMovement: number,
    yieldAmount: number,
  ) => {
    if (!categoryId) return
    const budget = budgetByTarget.get(key)
    const assigned = Number(budget?.assigned_amount ?? 0)
    const rollover = Number(budget?.rollover_amount ?? 0)
    const total = Number(budget?.total_budget ?? assigned + rollover)
    const current = byCategory.get(categoryId) ?? {
      assigned: 0, rollover: 0, budget: 0, spent: 0, savingsNet: 0, transferMovement: 0, yieldAmount: 0, available: 0, locations: 0,
    }
    current.assigned += assigned
    current.rollover += rollover
    current.budget += total
    current.spent += spent
    current.savingsNet += savingsNet
    current.transferMovement += transferMovement
    current.yieldAmount += yieldAmount
    current.available += calculateAvailableBalance({
      funded: total,
      spent,
      savingsNet,
      transferIn: transferMovement,
      yieldAmount,
    })
    current.locations += 1
    byCategory.set(categoryId, current)
  }

  for (const account of accounts ?? []) {
    const categoryId = categoryByLocation.get(`account:${account.id}`) ?? null
    if (account.currency_code !== currencyCode || account.has_wallets || !categoryId) continue
    const accountSummary = summary.accountById.get(account.id)
    addLocation(
      categoryId,
      `account:${account.id}`,
      accountSummary?.gasto ?? 0,
      accountSummary?.savingsNet ?? 0,
      (accountSummary?.transferIn ?? 0) - (accountSummary?.transferOut ?? 0),
      summary.yieldByAccount.get(account.id) ?? 0,
    )
  }

  for (const wallet of wallets ?? []) {
    if (!accountIds.has(wallet.account_id)) continue
    const categoryId = categoryByLocation.get(`wallet:${wallet.id}`) ?? null
    addLocation(
      categoryId,
      `wallet:${wallet.id}`,
      summary.gastoByWallet.get(wallet.id) ?? 0,
      summary.savingsByWallet.get(wallet.id) ?? 0,
      summary.transferByWallet.get(wallet.id) ?? 0,
      summary.yieldByWallet.get(wallet.id) ?? 0,
    )
  }

  return byCategory
}
