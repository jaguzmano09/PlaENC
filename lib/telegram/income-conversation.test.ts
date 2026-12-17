import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { advanceIncome, incomeConfirmationOption, normalizeIncomeOption, startIncome, type IncomeContext } from './income-conversation.ts'

const context: IncomeContext = {
  accounts: [{ id: 'a', name: 'Cuenta', has_wallets: false, currency_code: 'USD' }],
  destinations: [{ account_id: 'a', wallet_id: null, wallet_name: null, category_id: null, category_name: null, budget_assigned: false }],
  categories: [{ id: 'c', name: 'Trabajo' }], rates: {},
}

test('first income assigns category and asks for a foreign currency reference before confirmation', () => {
  let reply = startIncome('2026-12-16', true)
  reply = advanceIncome(reply.state!, 'Recibí 12,50 por trabajo', context)
  assert.equal(reply.state?.amount, 12.5)
  reply = advanceIncome(reply.state!, 'income:details', context)
  reply = advanceIncome(reply.state!, 'income:account:a', context)
  assert.equal(reply.state?.stage, 'category')
  reply = advanceIncome(reply.state!, 'income:category:c', context)
  assert.equal(reply.state?.stage, 'rate')
  reply = advanceIncome(reply.state!, '4.000,123456', context)
  assert.equal(reply.state?.stage, 'confirmation')
  assert.match(reply.text, /Trabajo/)
  assert.equal(reply.state?.source_cop_rate, 4000.123456)
  assert.match(reply.text, /4\.000,123456/)
  assert.equal(advanceIncome(reply.state!, 'income:confirm', context).confirm, true)
})

test('an account with an assigned category does not allow silently changing it', () => {
  const assigned: IncomeContext = { ...context, destinations: [{ ...context.destinations[0], category_id: 'c', category_name: 'Trabajo' }], rates: { USD: { rate_to_cop: 4000, rate_date: '2026-12-16' } } }
  let reply = advanceIncome(startIncome('2026-12-16', true).state!, '100 por trabajo', assigned)
  reply = advanceIncome(reply.state!, 'income:details', assigned)
  reply = advanceIncome(reply.state!, 'income:account:a', assigned)
  assert.equal(reply.state?.stage, 'confirmation')
  assert.equal(reply.state?.category_id, 'c')
  assert.equal(reply.state?.source_cop_rate_source, 'frankfurter_reference')
})

test('income capture asks for explicit consent before accepting financial details', () => {
  const first = startIncome('2026-12-16')
  assert.equal(first.state?.stage, 'consent')
  assert.equal(advanceIncome(first.state!, 'Recibí 500 por trabajo', context).state?.stage, 'consent')
  assert.equal(advanceIncome(first.state!, 'income:allow', context).state?.stage, 'input')
})

test('an account without active pockets explains why another destination is needed', () => {
  const noPockets: IncomeContext = { ...context, accounts: [{ ...context.accounts[0], has_wallets: true }], destinations: [] }
  let reply = advanceIncome(startIncome('2026-12-16', true).state!, '100 por trabajo', noPockets)
  reply = advanceIncome(reply.state!, 'income:details', noPockets)
  reply = advanceIncome(reply.state!, 'income:account:a', noPockets)
  assert.equal(reply.state?.stage, 'account')
  assert.match(reply.text, /no tiene bolsillos activos/)
})

test('confirmation buttons are bound to their own submission', () => {
  const state = { stage: 'confirmation' as const, occurred_at: '2026-12-16', amount: 10, account_id: 'a' }
  const option = incomeConfirmationOption('one', state)
  assert.equal(normalizeIncomeOption(option, 'one', state), 'income:confirm')
  assert.notEqual(normalizeIncomeOption(option, 'another', state), 'income:confirm')
  assert.notEqual(normalizeIncomeOption(option, 'one', { ...state, amount: 20 }), 'income:confirm')
  assert.ok(Buffer.byteLength(incomeConfirmationOption('12345678-1234-1234-1234-123456789012', state)) <= 64)
})
