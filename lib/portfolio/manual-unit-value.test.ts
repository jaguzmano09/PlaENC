import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { calculateManualPositionValue } from './manual-unit-value.ts'

test('calculates a manual unit valuation only with valid positive inputs', () => {
  assert.equal(calculateManualPositionValue('2.5', '60.25'), 150.625)
  for (const [units, price] of [['', '1'], ['1', ''], ['0', '1'], ['1', '-2'], ['Infinity', '1'], ['1e15', '1']]) {
    assert.equal(calculateManualPositionValue(units, price), null)
  }
})
