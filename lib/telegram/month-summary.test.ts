import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { formatMovementSummary } from './month-summary.ts'

test('separates currencies and transfer directions using dashboard flow calculations', () => {
  const base = { occurred_at: '2026-12-16', category_id: null }
  const result = formatMovementSummary([
    { ...base, type: 'Ingreso', amount: 100, account_id: 'a', destination_account_id: null, destination_amount: null },
    { ...base, type: 'Transferencia', amount: 20, account_id: 'a', destination_account_id: 'b', destination_amount: 2 },
    { ...base, type: 'Gasto', amount: 1, account_id: 'b', destination_account_id: null, destination_amount: null },
  ], new Map([['a', 'COP'], ['b', 'USD']]), '2026-12-16', 'month')
  assert.match(result, /Ingresos · 100 COP/)
  assert.match(result, /Transferencias enviadas · 20 COP/)
  assert.match(result, /Transferencias recibidas · 2 USD/)
  assert.match(result, /Gastos · 1 USD/)
})

test('today view has a clear empty state when activity occurred on another day', () => {
  const result = formatMovementSummary([{ type: 'Gasto', amount: 12, destination_amount: null, occurred_at: '2026-12-15', account_id: 'a', destination_account_id: null, category_id: null }], new Map([['a', 'COP']]), '2026-12-16', 'today')
  assert.match(result, /Aún no hay movimientos confirmados/)
})

test('month summary excludes other periods and future movements', () => {
  const movement = (date: string, amount: number) => ({ type: 'Gasto', amount, destination_amount: null, occurred_at: date, account_id: 'a', destination_account_id: null, category_id: null })
  const result = formatMovementSummary([
    movement('2026-11-30', 1000), movement('2026-12-01', 200),
    movement('2026-12-16', 30), movement('2026-12-17', 4000),
    movement('2027-01-01', 5000),
  ], new Map([['a', 'COP']]), '2026-12-16', 'month')
  assert.match(result, /Gastos · 230 COP/)
})
