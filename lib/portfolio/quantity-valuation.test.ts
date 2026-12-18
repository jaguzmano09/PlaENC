import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { needsUpdatedHoldingValue } from './valuation-guard.ts'

const base = {sameIdentity: true, isFund: false, previousQuantity: 2, nextQuantity: 3, previousValue: 100, suppliedValue: null}

test('requires a new total when valued holding units change', () => {
  assert.equal(needsUpdatedHoldingValue(base), true)
  assert.equal(needsUpdatedHoldingValue({...base, suppliedValue: 150}), false)
  assert.equal(needsUpdatedHoldingValue({...base, nextQuantity: 2}), false)
})

test('does not require a total for unvalued holdings or fund placeholder units', () => {
  assert.equal(needsUpdatedHoldingValue({...base, previousValue: null}), false)
  assert.equal(needsUpdatedHoldingValue({...base, isFund: true}), false)
  assert.equal(needsUpdatedHoldingValue({...base, sameIdentity: false}), false)
})
