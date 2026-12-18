import { createHash } from 'node:crypto'
import type { ExpenseCaptureState } from '../expense-capture/conversation.ts'

export function expenseConfirmationOption(submissionId: string, state: ExpenseCaptureState) {
  const fingerprint = createHash('sha256').update(JSON.stringify(state)).digest('hex').slice(0, 10)
  return `expense:confirm:${submissionId}:${fingerprint}`
}

export function normalizeExpenseOption(option: string, submissionId: string, state: ExpenseCaptureState) {
  if (option === 'confirm' || option.startsWith('expense:confirm:')) {
    return state.stage === 'awaiting_confirmation' && option === expenseConfirmationOption(submissionId, state) ? 'confirm' : null
  }
  return option
}

export function protectExpenseOptions(options: { id: string; label: string }[], submissionId: string, state: ExpenseCaptureState) {
  return options.map((option) => option.id === 'confirm' && state.stage === 'awaiting_confirmation'
    ? { ...option, id: expenseConfirmationOption(submissionId, state) }
    : option)
}
