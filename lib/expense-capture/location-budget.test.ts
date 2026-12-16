import { strict as assert } from 'node:assert'
import { describe, test } from 'node:test'
import { findLocationBudget, hasLocationTransferIn } from './location-budget.ts'

describe('Telegram location budget lookup', () => {
  test('matches pocket budgets by wallet even when account_id is null', () => {
    const budget = findLocationBudget(
      { account_id: 'account-dale', wallet_id: 'wallet-subscriptions' },
      [
        { account_id: 'account-dale', wallet_id: null, assigned_amount: 100, rollover_amount: 0 },
        { account_id: null, wallet_id: 'wallet-subscriptions', assigned_amount: 250000, rollover_amount: 0 },
      ],
    )
    assert.equal(budget?.wallet_id, 'wallet-subscriptions')
    assert.equal(budget?.assigned_amount, 250000)
  })

  test('keeps account-level budgets separate from pocket budgets', () => {
    const budget = findLocationBudget(
      { account_id: 'account-cash', wallet_id: null },
      [
        { account_id: null, wallet_id: 'wallet-other', assigned_amount: 500, rollover_amount: 0 },
        { account_id: 'account-cash', wallet_id: null, assigned_amount: 1000, rollover_amount: 0 },
      ],
    )
    assert.equal(budget?.account_id, 'account-cash')
    assert.equal(budget?.assigned_amount, 1000)
  })

  test('detects transfer funding with the destination wallet or account semantics from the database', () => {
    const location = { account_id: 'account-dale', wallet_id: 'wallet-subscriptions', category_id: 'category-subs' }
    assert.equal(hasLocationTransferIn(location, [{
      destination_account_id: 'account-dale',
      destination_wallet_id: 'wallet-subscriptions',
      destination_category_id: 'category-subs',
      amount: 50000,
      destination_amount: null,
    }]), true)
    assert.equal(hasLocationTransferIn(location, [{
      destination_account_id: 'account-dale',
      destination_wallet_id: null,
      destination_category_id: 'category-subs',
      amount: 50000,
      destination_amount: null,
    }]), false)
  })
})
