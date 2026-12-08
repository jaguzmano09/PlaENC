import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { getMonthSummary } from './dashboard.ts'
import { getCategoryLocationBudgets } from './category-location-budgets.ts'
import { calculateDailyYield } from '../yield-calculation.ts'
import { calculateRollover } from '../finance/rollover.ts'

type Row = Record<string, unknown>

// A query double exercises application aggregation and pagination, not database RLS.
function client(tables: Record<string, Row[]>) {
  return {
    rpc(name: string) {
      assert.equal(name, 'get_month_location_categories')
      const accounts = (tables.accounts ?? []).filter((row) => !row.has_wallets && row.category_id)
        .map((row) => ({ location_type: 'account', location_id: row.id, category_id: row.category_id }))
      const wallets = (tables.wallets ?? []).filter((row) => row.category_id)
        .map((row) => ({ location_type: 'wallet', location_id: row.id, category_id: row.category_id }))
      return Promise.resolve({ data: [...accounts, ...wallets], error: null })
    },
    from(table: string) {
      let rows = [...(tables[table] ?? [])]
      const query = {
        select() { return query },
        eq(key: string, value: unknown) { rows = rows.filter(row => row[key] === value); return query },
        gte(key: string, value: string) { rows = rows.filter(row => String(row[key]) >= value); return query },
        lt(key: string, value: string) { rows = rows.filter(row => String(row[key]) < value); return query },
        order(key: string) { rows.sort((a, b) => String(a[key]).localeCompare(String(b[key]))); return query },
        range(from: number, to: number) { rows = rows.slice(from, to + 1); return query },
        then(resolve: (value: { data: Row[]; error: null }) => unknown) { return Promise.resolve({ data: rows, error: null }).then(resolve) },
      }
      return query
    },
  } as unknown as Parameters<typeof getMonthSummary>[0]
}

function transaction(id: string, overrides: Row = {}): Row {
  return {
    id, type: 'Gasto', amount: 10, status: 'confirmada', occurred_at: '2026-11-10',
    account_id: 'cop', wallet_id: null, category_id: 'daily', savings_operation: null,
    destination_account_id: null, destination_wallet_id: null, destination_category_id: null,
    destination_amount: null, ...overrides,
  }
}

test('monthly aggregation reads every transaction page and excludes other dates and review states', async () => {
  const db = client({
    accounts: [{ id: 'cop', currency_code: 'COP' }],
    wallet_budgets: [{ account_id: 'cop', assigned_amount: 10000, rollover_amount: 0, total_budget: 10000, period_month: '2026-11-01' }],
    transactions: [
      ...Array.from({ length: 501 }, (_, i) => transaction(String(i))),
      ...['pendiente_revision', 'duplicado', 'descartada'].map(status => transaction(status, { status, amount: 999999 })),
      transaction('previous', { occurred_at: '2026-10-31' }),
      transaction('next', { occurred_at: '2026-12-01' }),
    ],
  })
  const summary = await getMonthSummary(db, '2026-11-01')
  assert.equal(summary.totals.gasto, 5010)
  assert.equal(summary.accountById.get('cop')?.balance, 4990)
  assert.equal(summary.expenseCharts.daily.get('2026-11-10'), 5010)
})

test('daily spending totals stay in each account currency and exclude transfers', async () => {
  const db = client({
    accounts: [{ id: 'cop', currency_code: 'COP' }, { id: 'usd', currency_code: 'USD' }],
    wallet_budgets: [],
    transactions: [
      transaction('cop-expense', { amount: 3000 }),
      transaction('usd-expense', { account_id: 'usd', amount: 12 }),
      transaction('conversion-expense', { type: 'Transferencia', account_id: 'cop', amount: 54000, destination_account_id: 'usd', destination_amount: 12 }),
    ],
  })
  const summary = await getMonthSummary(db, '2026-11-01', 'COP')
  const foreign = await getMonthSummary(db, '2026-11-01', 'USD')
  assert.equal(summary.dailyExpensesByCurrency.get('COP')?.get('2026-11-10'), 3000)
  assert.equal(foreign.dailyExpensesByCurrency.get('USD')?.get('2026-11-10'), 12)
})

test('cross-currency transfer reconciles account and category ledgers without adding units', async () => {
  const db = client({
    accounts: [
      { id: 'usd', currency_code: 'USDC', category_id: 'work', has_wallets: false },
      { id: 'cop', currency_code: 'COP', category_id: 'daily', has_wallets: false },
    ],
    wallet_budgets: [
      { account_id: 'usd', wallet_id: null, assigned_amount: 0, rollover_amount: 120, total_budget: 120, period_month: '2026-11-01' },
      { account_id: 'cop', wallet_id: null, assigned_amount: 0, rollover_amount: 150000, total_budget: 150000, period_month: '2026-11-01' },
    ],
    transactions: [transaction('transfer', { type: 'Transferencia', account_id: 'usd', category_id: 'work', amount: 100, destination_account_id: 'cop', destination_category_id: 'daily', destination_amount: 390000 }), transaction('expense', { amount: 50000 })],
  })
  for (const [currency, account, category, expected] of [
    ['USDC', 'usd', 'work', 20], ['COP', 'cop', 'daily', 490000],
  ] as const) {
    const summary = await getMonthSummary(db, '2026-11-01', currency)
    const categories = await getCategoryLocationBudgets(db, '2026-11-01', Promise.resolve(summary), currency)
    assert.equal(summary.accountById.get(account)?.balance, expected)
    assert.equal(categories.get(category)?.available, expected)
    assert.equal(summary.balance, expected)
    assert.equal(summary.accountById.size, 1)
    assert.equal(categories.size, 1)
  }
})

test('pocket-specific daily yield reconciles parent, category and signed month-end carry', async () => {
  const db = client({
    accounts: [{ id: 'cop', currency_code: 'COP', category_id: null, has_wallets: true }],
    wallets: [{ id: 'earning', account_id: 'cop', category_id: 'daily' }, { id: 'deficit', account_id: 'cop', category_id: 'daily' }],
    wallet_budgets: [
      { account_id: null, wallet_id: 'earning', assigned_amount: 100, rollover_amount: 1000, total_budget: 1100, period_month: '2026-11-01' },
      { account_id: null, wallet_id: 'deficit', assigned_amount: 0, rollover_amount: -20, total_budget: -20, period_month: '2026-11-01' },
    ],
    yield_configs: [{ id: 'rate-config', wallet_id: 'earning', account_id: null, start_date: '2026-11-01', is_active: true }],
    yield_rates: [{ config_id: 'rate-config', ea_percent: 10, valid_from: '2026-11-01' }],
    transactions: [transaction('income', { type: 'Ingreso', wallet_id: 'earning', amount: 100 }), transaction('expense', { wallet_id: 'earning', amount: 50 })],
  })
  const summary = await getMonthSummary(db, '2026-11-01')
  const interest = calculateDailyYield({ openingBalance: 1000, periodStart: '2026-11-01', periodEnd: '2026-12-01', activationDate: '2026-11-01', movements: [{ date: '2026-11-10', amount: 50 }], rates: [{ eaPercent: 10, validFrom: '2026-11-01' }] })
  const categories = await getCategoryLocationBudgets(db, '2026-11-01', Promise.resolve(summary))
  assert.equal(summary.yieldByWallet.get('earning'), interest)
  assert.equal(summary.yieldByWallet.has('deficit'), false)
  const expected = 1030 + interest
  assert.equal(summary.accountById.get('cop')?.balance, expected)
  assert.equal(categories.get('daily')?.available, expected)
  assert.equal(summary.balance, expected)
  assert.equal(calculateRollover({ funded: 1080, spent: 50, yieldAmount: interest }), expected)
})
