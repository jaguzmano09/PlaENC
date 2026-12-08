import assert from 'node:assert/strict'
import test from 'node:test'
import { groupCurrencyBudgetsByCategory } from './dashboard-currency-budgets.ts'

test('foreign-currency budget section shows one category total with location details', () => {
  const categories = groupCurrencyBudgetsByCategory([
    { id: 'airtm-1', name: 'Airtm / Fondos', categoryId: 'investments', category: 'Fondos y acciones', budget: 120, spent: 20, available: 100 },
    { id: 'airtm-2', name: 'Airtm / Trading', categoryId: 'investments', category: 'Fondos y acciones', budget: 80, spent: 5, available: 75 },
  ])

  assert.equal(categories.length, 1)
  assert.equal(categories[0].name, 'Fondos y acciones')
  assert.equal(categories[0].budget, 200)
  assert.equal(categories[0].spent, 25)
  assert.equal(categories[0].available, 175)
  assert.equal(categories[0].locations.length, 2)
})

test('unassigned destinations remain in a separate group and unlike categories stay distinct', () => {
  const categories = groupCurrencyBudgetsByCategory([
    { id: 'one', name: 'Airtm', categoryId: 'investments', category: 'Fondos y acciones', budget: 100, spent: 0, available: 100 },
    { id: 'two', name: 'Exchange', categoryId: null, category: 'Sin categoría', budget: 10, spent: 2, available: 8 },
  ])

  assert.deepEqual(new Set(categories.map((category) => category.id)), new Set(['unassigned', 'investments']))
  assert.equal(categories.length, 2)
})
