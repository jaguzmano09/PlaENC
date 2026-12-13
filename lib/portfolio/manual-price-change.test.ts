import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compareManualStockValuation } from './manual-price-change.ts'

const base = {
  asset_name: 'Nu Holdings',
  asset_type: 'stock',
  ticker: 'NU',
  quantity: 10,
  current_value: 100,
  currency_code: 'USD',
  valued_at: '2026-12-12T15:00:00.000Z',
}

test('compares unit prices so adding units does not look like a market move', () => {
  const result = compareManualStockValuation(base, { ...base, quantity: 20, current_value: 200 })
  assert.equal(result.change_pct, 0)
  assert.equal(result.change_compared_at, base.valued_at)
})

test('reports a unit-price change for a manually updated stock', () => {
  const result = compareManualStockValuation(base, { ...base, current_value: 103 })
  assert.ok(result.change_pct !== null && Math.abs(result.change_pct - 3) < 1e-10)
  assert.equal(result.change_compared_at, base.valued_at)
})

test('does not compare different identity, currency, or non-stock assets', () => {
  assert.equal(compareManualStockValuation(base, { ...base, ticker: 'XYZ' }).change_pct, null)
  assert.equal(compareManualStockValuation(base, { ...base, currency_code: 'COP' }).change_pct, null)
  assert.equal(compareManualStockValuation(base, { ...base, asset_type: 'fund' }).change_pct, null)
})

test('requires two dated, positive valuations', () => {
  assert.equal(compareManualStockValuation({ ...base, current_value: null }, base).change_pct, null)
  assert.equal(compareManualStockValuation({ ...base, valued_at: null }, base).change_pct, null)
  assert.equal(compareManualStockValuation(base, { ...base, current_value: null }).change_pct, null)
})
