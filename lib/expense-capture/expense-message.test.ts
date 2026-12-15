import { strict as assert } from 'node:assert'
import { describe, test } from 'node:test'
import { parseExpenseMessage } from './expense-message.ts'
import { advanceExpenseCapture, directAction, startExpenseCapture, type ExpenseCaptureAccount, type ExpenseCaptureDestination } from './conversation.ts'

const accounts: ExpenseCaptureAccount[] = [
  { id: 'account-dale', name: 'Dale', has_wallets: true },
  { id: 'account-cash', name: 'Efectivo', has_wallets: false },
]
const destinations: ExpenseCaptureDestination[] = [
  { account_id: 'account-dale', wallet_id: 'wallet-market', wallet_name: 'Mercado', category_id: 'category-market', category_name: 'Mercado', budget_assigned: true },
  { account_id: 'account-cash', wallet_id: null, wallet_name: null, category_id: 'category-other', category_name: 'Otros', budget_assigned: false },
]

describe('Telegram expense message parsing and review', () => {
  test('parses Colombian thousands separators and keeps the full description', () => {
    assert.deepEqual(parseExpenseMessage('Gasté $18.500 en pollo para el almuerzo'), { ok: true, amount: 18500, description: 'pollo para el almuerzo' })
  })

  test('asks for missing details without inventing a value', () => {
    assert.deepEqual(parseExpenseMessage('Gasté 18.500'), { ok: false, reason: 'missing_description', amount: 18500 })
    assert.deepEqual(parseExpenseMessage('pollo para el almuerzo'), { ok: false, reason: 'missing_amount', description: 'pollo para el almuerzo' })
  })

  test('requires an eligible, budgeted location and explicit final confirmation', () => {
    const first = startExpenseCapture('Gasté 1800 en almuerzo', '2026-12-14', accounts, destinations)
    assert.equal(first.state?.stage, 'awaiting_account')
    assert.deepEqual(first.options?.map((item) => item.id), ['account:account-dale'])

    const account = advanceExpenseCapture(first.state!, { type: 'select_account', account_id: 'account-dale' }, accounts, destinations)
    assert.equal(account.state?.stage, 'awaiting_wallet')
    const wallet = advanceExpenseCapture(account.state!, { type: 'select_wallet', wallet_id: 'wallet-market' }, accounts, destinations)
    assert.equal(wallet.state?.stage, 'awaiting_confirmation')
    assert.equal(wallet.confirmation, undefined)

    const confirmAction = directAction(wallet.state!, 'confirmar', wallet.options!.map((option) => option.id))
    const confirmed = advanceExpenseCapture(wallet.state!, confirmAction, accounts, destinations)
    assert.equal(confirmed.confirmation?.amount, 1800)
    assert.equal(confirmed.confirmation?.category_id, 'category-market')
  })

  test('cancel clears the draft without producing a confirmation', () => {
    const first = startExpenseCapture('Gasté 1800 en almuerzo', '2026-12-14', accounts, destinations)
    const canceled = advanceExpenseCapture(first.state!, { type: 'cancel' }, accounts, destinations)
    assert.equal(canceled.state, null)
    assert.equal(canceled.confirmation, undefined)
  })
})
