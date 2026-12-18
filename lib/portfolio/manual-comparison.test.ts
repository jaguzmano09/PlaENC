import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { manualComparison } from './manual-comparison.ts'

test('compares only positions with both a value and a positive known cost', () => {
  const result = manualComparison([
    {quantity: 2, cost_basis: 10, current_value: 30},
    {quantity: 1, cost_basis: 0, current_value: 100},
    {quantity: 3, cost_basis: 5, current_value: null},
  ])
  assert.deepEqual(result, {count: 1, cost: 20, value: 30})
})

test('does not infer a comparison from missing costs or valuations', () => {
  assert.deepEqual(manualComparison([{quantity: 1, cost_basis: 0, current_value: 30}]), {count: 0, cost: 0, value: 0})
})
