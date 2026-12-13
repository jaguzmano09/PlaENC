import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calculatePortfolioCopEstimate } from './reporting.ts'

test('combines known values with dated FX while retaining incomplete status', () => {
  const totals = new Map([
    ['COP', { current: 100_000, unvaluedCount: 0 }],
    ['USD', { current: 10, unvaluedCount: 1 }],
  ])
  const rates = {
    COP: { currencyCode: 'COP', rateToCop: 1, rateDate: '2026-12-12', source: 'cop' as const },
    USD: { currencyCode: 'USD', rateToCop: 4000, rateDate: '2026-12-11', source: 'frankfurter_reference' as const },
  }
  const result = calculatePortfolioCopEstimate(totals, rates, '2026-12-12')
  assert.equal(result.knownCop, 140_000)
  assert.equal(result.complete, false)
  assert.equal(result.unvaluedPositions, 1)
})

test('does not invent a complete COP value without a reference for every valued currency', () => {
  const totals = new Map([['USDC', { current: 25, unvaluedCount: 0 }]])
  const result = calculatePortfolioCopEstimate(totals, {}, '2026-12-12')
  assert.equal(result.knownCop, 0)
  assert.equal(result.complete, false)
  assert.equal(result.missingRates, 1)
})

test('rejects stale foreign-exchange references', () => {
  const totals = new Map([['USD', { current: 25, unvaluedCount: 0 }]])
  const rates = { USD: { currencyCode: 'USD', rateToCop: 4000, rateDate: '2026-12-01', source: 'frankfurter_reference' as const } }
  const result = calculatePortfolioCopEstimate(totals, rates, '2026-12-12')
  assert.equal(result.knownCop, 0)
  assert.equal(result.complete, false)
  assert.equal(result.missingRates, 1)
})
