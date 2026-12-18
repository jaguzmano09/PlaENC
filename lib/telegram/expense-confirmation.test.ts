import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { expenseConfirmationOption, normalizeExpenseOption, protectExpenseOptions } from './expense-confirmation.ts'
import type { ExpenseCaptureState } from '../expense-capture/conversation.ts'

const state: ExpenseCaptureState = { stage: 'awaiting_confirmation', occurred_at: '2026-12-18', amount: 5000, description: 'café', account_id: 'a', wallet_id: null, category_id: 'c', currency_code: 'COP', source_cop_rate: 1, source_cop_rate_date: '2026-12-18', source_cop_rate_source: 'cop' }
const submission = '12345678-1234-1234-1234-123456789012'

test('expense confirmation is bound to the submission and reviewed values', () => {
  const option = expenseConfirmationOption(submission, state)
  assert.ok(Buffer.byteLength(option) <= 64)
  assert.equal(normalizeExpenseOption(option, submission, state), 'confirm')
  assert.equal(normalizeExpenseOption(option, 'another', state), null)
  assert.equal(normalizeExpenseOption(option, submission, { ...state, amount: 6000 }), null)
  assert.equal(normalizeExpenseOption('confirm', submission, state), null)
  assert.equal(protectExpenseOptions([{ id: 'confirm', label: 'Confirmar' }], submission, state)[0].id, option)
})
