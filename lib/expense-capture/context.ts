import 'server-only'
import type { createServiceRoleClient } from '@/lib/supabase/server'
import type { ExpenseCaptureAccount, ExpenseCaptureDestination } from './conversation'
import { findLocationBudget, hasLocationTransferIn } from './location-budget.ts'

type ServiceClient = ReturnType<typeof createServiceRoleClient>

export function bogotaToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

export function bogotaMonthStart(now = new Date()) { return `${bogotaToday(now).slice(0, 7)}-01` }

function nextMonthStart(monthStart: string) {
  const [year, month] = monthStart.split('-').map(Number)
  return `${month === 12 ? year + 1 : year}-${String(month === 12 ? 1 : month + 1).padStart(2, '0')}-01`
}

export function isExpenseBudgetAssigned(assignedAmount: number, rolloverAmount: number, transferIn: boolean) {
  return assignedAmount > 0 || rolloverAmount > 0 || transferIn
}

export async function loadExpenseCaptureContext(db: ServiceClient, userId: string) {
  const periodMonth = bogotaMonthStart()
  const nextMonth = nextMonthStart(periodMonth)
  const [accountResult, walletResult, budgetResult, transferResult] = await Promise.all([
    db.from('accounts').select('id,name,has_wallets,currency_code').eq('user_id', userId).eq('is_active', true).order('name'),
    db.from('wallets').select('id,name,account_id').eq('user_id', userId).eq('is_active', true).order('name'),
    db.from('wallet_budgets').select('account_id,wallet_id,assigned_amount,rollover_amount').eq('user_id', userId).eq('period_month', periodMonth),
    db.from('transactions').select('destination_account_id,destination_wallet_id,destination_category_id,amount,destination_amount').eq('user_id', userId).eq('type', 'Transferencia').eq('status', 'confirmada').gte('occurred_at', periodMonth).lt('occurred_at', nextMonth),
  ])
  if (accountResult.error || walletResult.error || budgetResult.error || transferResult.error) return null
  const accounts = (accountResult.data ?? []).map((account) => ({
    id: account.id,
    name: account.name,
    has_wallets: account.has_wallets || (walletResult.data ?? []).some((wallet) => wallet.account_id === account.id),
    currency_code: account.currency_code,
  })).sort((left, right) => {
    const copOrder = (left.currency_code === 'COP' ? 0 : 1) - (right.currency_code === 'COP' ? 0 : 1)
    return copOrder || left.name.localeCompare(right.name, 'es')
  }) satisfies ExpenseCaptureAccount[]
  const activeAccountIds = new Set(accounts.map((account) => account.id))
  const locations: { account_id: string; wallet_id: string | null; wallet_name: string | null }[] = []
  for (const account of accounts) {
    const wallets = (walletResult.data ?? []).filter((wallet) => wallet.account_id === account.id)
    if (account.has_wallets) locations.push(...wallets.map((wallet) => ({ account_id: account.id, wallet_id: wallet.id, wallet_name: wallet.name })))
    else locations.push({ account_id: account.id, wallet_id: null, wallet_name: null })
  }
  const categorized = await Promise.all(locations.map(async (location) => {
    const { data, error } = await db.rpc('get_effective_location_category', { p_user_id: userId, p_account_id: location.account_id, p_wallet_id: location.wallet_id, p_period_month: periodMonth })
    return { ...location, category_id: data, category_error: Boolean(error) }
  }))
  if (categorized.some((location) => location.category_error)) return null
  const categoryIds = Array.from(new Set(categorized.flatMap((location) => location.category_id ? [location.category_id] : [])))
  const categoryResult = categoryIds.length ? await db.from('categories').select('id,name').eq('user_id', userId).in('id', categoryIds) : { data: [], error: null }
  if (categoryResult.error) return null
  const destinations: ExpenseCaptureDestination[] = categorized.filter((location) => activeAccountIds.has(location.account_id)).map((location) => {
    const budget = findLocationBudget(location, budgetResult.data ?? [])
    const transferIn = hasLocationTransferIn(location, transferResult.data ?? [])
    const category = (categoryResult.data ?? []).find((item) => item.id === location.category_id)
    return {
      account_id: location.account_id,
      wallet_id: location.wallet_id,
      wallet_name: location.wallet_name,
      category_id: category?.id ?? null,
      category_name: category?.name ?? null,
      budget_assigned: isExpenseBudgetAssigned(Number(budget?.assigned_amount ?? 0), Number(budget?.rollover_amount ?? 0), transferIn),
    }
  })
  return { accounts, destinations, periodMonth }
}
