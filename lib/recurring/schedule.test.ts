import test from 'node:test'
import assert from 'node:assert/strict'
import { getOccurrenceDates } from './schedule.ts'

test('monthly obligations preserve the anchor day and clamp to month end', () => {
  const rule = { recurrence: 'monthly' as const, interval_days: null, start_date: '2026-01-31', end_date: null }
  assert.deepEqual(getOccurrenceDates(rule, '2026-02'), ['2026-02-28'])
  assert.deepEqual(getOccurrenceDates(rule, '2026-03'), ['2026-03-31'])
})

test('weekly and custom schedules return only dates within the selected month', () => {
  assert.deepEqual(getOccurrenceDates({ recurrence: 'weekly', interval_days: null, start_date: '2026-12-01', end_date: null }, '2026-12'), ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29'])
  assert.deepEqual(getOccurrenceDates({ recurrence: 'every_n_days', interval_days: 10, start_date: '2026-12-04', end_date: '2026-12-20' }, '2026-12'), ['2026-12-04', '2026-12-14'])
})

test('annual schedule respects the anchored month and selected boundaries', () => {
  const rule = { recurrence: 'annual' as const, interval_days: null, start_date: '2020-06-15', end_date: null }
  assert.deepEqual(getOccurrenceDates(rule, '2026-06'), ['2026-06-15'])
  assert.deepEqual(getOccurrenceDates(rule, '2026-07'), [])
})
