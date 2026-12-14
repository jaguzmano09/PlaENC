import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceExpenseCapture, directAction, hasExpenseIntent, replyOptionIds, startExpenseCapture, type ExpenseCaptureReply } from './expense-conversation.ts'

const date = '2026-12-13'
const accounts = [{ id: 'a', name: 'Banco', has_wallets: true }, { id: 'b', name: 'Caja', has_wallets: false }]
const base = { category_id: 'c', category_name: 'Comida', budget_assigned: true }
const destinations = [
  { ...base, account_id: 'a', wallet_id: 'w', wallet_name: 'Almuerzo' },
  { ...base, account_id: 'b', wallet_id: null, wallet_name: null },
]

function chat(message: string, suggestion?: string) {
  assert.ok(hasExpenseIntent(message))
  let reply: ExpenseCaptureReply = startExpenseCapture(message, date, accounts, destinations, suggestion)
  let ids = replyOptionIds(reply, null, 10)
  return (text: string) => {
    assert.ok(reply.state)
    assert.equal(reply.confirmation, undefined)
    const previous = { state: reply.state, option_ids: ids }
    reply = advanceExpenseCapture(reply.state, directAction(reply.state, text, ids), accounts, destinations)
    ids = replyOptionIds(reply, previous, 10)
    return reply
  }
}

test('reject suggestion, retry wallet choice and explicitly confirm', () => {
  const send = chat('Gasté $1.800 en almuerzo', 'b:')
  assert.equal(send('No').state?.stage, 'awaiting_account')
  assert.equal(send('1').state?.stage, 'awaiting_wallet')
  assert.equal(send('9').state?.stage, 'awaiting_wallet')
  assert.equal(send('1').state?.stage, 'awaiting_confirmation')
  assert.equal(send('quizás').confirmation, undefined)
  assert.deepEqual(send('1').confirmation, {
    amount: 1800, occurred_at: date, description: 'almuerzo', account_id: 'a', wallet_id: 'w', category_id: 'c',
  })
})

test('accept suggestion without saving and cancel review', () => {
  const send = chat('Pagué 1800 en comida', 'b:')
  assert.equal(send('sí').state?.stage, 'awaiting_confirmation')
  assert.equal(send('no').state, null)
})

test('collect missing details and review a direct account', () => {
  for (const [first, second] of [['Compré pan', '1800'], ['1800', 'pan']]) {
    const send = chat(first)
    assert.equal(send(second).state?.stage, 'awaiting_account')
    assert.equal(send('2').state?.stage, 'awaiting_confirmation')
    assert.equal(send('confirmar').confirmation?.wallet_id, null)
  }
})

test('reject ambiguous amounts and destinations without budget or category', () => {
  assert.equal(startExpenseCapture('Gasté 1,80 en pan', date, accounts, destinations).state, null)
  const blocked = [{ ...destinations[0], category_id: null }, { ...destinations[1], budget_assigned: false }]
  assert.equal(startExpenseCapture('1800 pan', date, accounts, blocked).state?.stage, 'blocked')
})
