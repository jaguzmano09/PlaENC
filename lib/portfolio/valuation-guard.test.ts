import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { keepsNewerValuation } from './valuation-guard.ts'

test('keeps a stored balance when the provider cut is older', () => {
  assert.equal(keepsNewerValuation('2026-12-13T12:00:00-05:00', '2026-12-12T12:00:00-05:00'), true)
})

test('accepts a provider cut that is newer than the stored balance', () => {
  assert.equal(keepsNewerValuation('2026-12-11T12:00:00-05:00', '2026-12-12T12:00:00-05:00'), false)
})

test('does not rewrite an equal cut', () => {
  assert.equal(keepsNewerValuation('2026-12-12T12:00:00-05:00', '2026-12-12T12:00:00-05:00'), true)
})

test('allows the first valuation when there is no stored date', () => {
  assert.equal(keepsNewerValuation(null, '2026-12-12T12:00:00-05:00'), false)
  assert.equal(keepsNewerValuation(undefined, '2026-12-12T12:00:00-05:00'), false)
})

test('fails open for unreadable dates instead of blocking a refresh', () => {
  assert.equal(keepsNewerValuation('not-a-date', '2026-12-12T12:00:00-05:00'), false)
  assert.equal(keepsNewerValuation('2026-12-12T12:00:00-05:00', 'not-a-date'), false)
})
