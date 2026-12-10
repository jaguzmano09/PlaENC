import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { summarizeDashboardExpenses, summarizeDailyFlowsByCurrency } from './dashboard-charts.ts'

test('groups expenses by actual date and category without mixing currencies or other movement types', () => {
  const result = summarizeDashboardExpenses([
    { type: 'Gasto', amount: 100, occurred_at: '2026-02-02', account_id: 'cop', category_id: 'food' },
    { type: 'Gasto', amount: '50', occurred_at: '2026-02-02', account_id: 'cop', category_id: 'food' },
    { type: 'Gasto', amount: 20, occurred_at: '2026-02-05', account_id: 'cop', category_id: null },
    { type: 'Ingreso', amount: 500, occurred_at: '2026-02-05', account_id: 'cop', category_id: 'food' },
    { type: 'Gasto', amount: 30, occurred_at: '2026-02-05', account_id: 'usd', category_id: 'food' },
  ], new Set(['cop']))
  assert.deepEqual(Array.from(result.daily), [['2026-02-02', 150], ['2026-02-05', 20]])
  assert.deepEqual(Array.from(result.dailyCategories.get('2026-02-02') ?? []), [['food', 150]])
  assert.deepEqual(Array.from(result.categories), [['food', 150], ['', 20]])
})

test('returns empty charts without matching expenses', () => {
  const result = summarizeDashboardExpenses([], new Set(['cop']))
  assert.equal(result.daily.size, 0)
  assert.equal(result.categories.size, 0)
})

test('keeps transfers separate from expenses and preserves endpoint currencies', () => {
  const flows = summarizeDailyFlowsByCurrency([
    { type: 'Gasto', amount: 100, destination_amount: null, destination_account_id: null, occurred_at: '2026-12-09', account_id: 'cop-a', category_id: 'food' },
    { type: 'Ingreso', amount: 500, destination_amount: null, destination_account_id: null, occurred_at: '2026-12-09', account_id: 'cop-a', category_id: 'salary' },
    { type: 'Transferencia', amount: 200, destination_amount: null, destination_account_id: 'cop-b', occurred_at: '2026-12-09', account_id: 'cop-a', category_id: 'food' },
    { type: 'Transferencia', amount: 25, destination_amount: 87500, destination_account_id: 'cop-a', occurred_at: '2026-12-09', account_id: 'usd', category_id: 'savings' },
  ], new Map([['cop-a', 'COP'], ['cop-b', 'COP'], ['usd', 'USD']]))
  assert.deepEqual(flows.get('COP')?.get('2026-12-09'), { expense: 100, income: 500, transferIn: 87700, transferOut: 200 })
  assert.deepEqual(flows.get('USD')?.get('2026-12-09'), { expense: 0, income: 0, transferIn: 0, transferOut: 25 })
})
