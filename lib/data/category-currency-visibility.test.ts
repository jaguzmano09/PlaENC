import assert from 'node:assert/strict'
import test from 'node:test'
import { shouldShowCategoryInCurrency } from './category-currency-visibility.ts'

test('an active category assigned only to a foreign-currency account has no empty COP duplicate', () => {
  const allocations = [{ categoryId: 'investments', currency: 'USDC' }]
  assert.equal(shouldShowCategoryInCurrency('investments', 'COP', true, allocations), false)
  assert.equal(shouldShowCategoryInCurrency('investments', 'USDC', true, allocations), true)
})

test('a category remains visible in each currency where it has a location allocation', () => {
  const allocations = [
    { categoryId: 'investments', currency: 'COP' },
    { categoryId: 'investments', currency: 'USDC' },
  ]
  assert.equal(shouldShowCategoryInCurrency('investments', 'COP', true, allocations), true)
  assert.equal(shouldShowCategoryInCurrency('investments', 'USDC', true, allocations), true)
})

test('unallocated active categories appear once in COP as before', () => {
  assert.equal(shouldShowCategoryInCurrency('new-category', 'COP', true, []), true)
  assert.equal(shouldShowCategoryInCurrency('new-category', 'USD', true, []), false)
})
