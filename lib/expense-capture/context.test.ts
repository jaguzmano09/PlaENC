import { strict as assert } from 'node:assert'
import { describe, test } from 'node:test'
import { isExpenseBudgetAssigned } from './context.ts'

describe('expense-capture budget eligibility', () => {
  test('matches the database trigger when a positive assignment offsets a negative rollover', () => {
    assert.equal(isExpenseBudgetAssigned(100, -150, false), true)
  })

  test('accepts a positive rollover or destination transfer as funding', () => {
    assert.equal(isExpenseBudgetAssigned(0, 12, false), true)
    assert.equal(isExpenseBudgetAssigned(0, 0, true), true)
  })

  test('rejects an unfunded location', () => {
    assert.equal(isExpenseBudgetAssigned(0, 0, false), false)
    assert.equal(isExpenseBudgetAssigned(-5, -10, false), false)
  })
})
