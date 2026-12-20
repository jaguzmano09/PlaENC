import { test } from 'node:test'
import assert from 'node:assert/strict'
import { groupDashboardAccounts, type DashboardDestination } from './group-accounts.ts'

const account = (id: string, is_active = true) => ({ id, name: id, is_active, has_wallets: true })
const destination = (accountId: string, available: number | null, extra: Partial<DashboardDestination> = {}): DashboardDestination => ({
  id: accountId, accountId, name: 'Pocket', accountName: accountId, categoryId: null, categoryName: null, available, assigned: 0, rollover: 0, spent: 0, yieldAmount: 0, hasBudget: false, hasActivity: false, hasPeriodAssignment: false, isPocket: true, isActive: true, ...extra,
})

test('funded quiet accounts and inactive historical accounts precede unused accounts', () => {
  const grouped = groupDashboardAccounts([account('unused'), account('history', false), account('funded')], [destination('history', -50, { hasActivity: true }), destination('funded', 100, { hasBudget: true })])
  assert.deepEqual(grouped.map((group) => group.id), ['funded', 'history', 'unused'])
  assert.equal(grouped[1].available, -50)
})

test('pocket totals are grouped by identity, retain negative values and never add parent balances', () => {
  const grouped = groupDashboardAccounts([account('a'), account('b')], [destination('a', 120), destination('a', -20), destination('b', 1000)])
  assert.equal(grouped[0].available, 100)
  assert.equal(grouped[0].destinations.length, 2)
  assert.equal(grouped[1].available, 1000)
})

test('missing allocation stays distinct from zero and mixed allocations are disclosed', () => {
  const grouped = groupDashboardAccounts([account('a'), account('b')], [destination('a', 0, { hasBudget: true }), destination('a', null), destination('b', null)])
  assert.equal(grouped[0].available, 0)
  assert.equal(grouped[0].partial, true)
  assert.equal(grouped[0].relevant, true)
  assert.equal(grouped[1].available, null)
})

test('rollover alone does not make an account active in the selected month', () => {
  const grouped = groupDashboardAccounts([account('rollover'), account('assigned'), account('movement')], [
    destination('rollover', 100, { hasBudget: true, rollover: 100 }),
    destination('assigned', 50, { hasBudget: true, hasPeriodAssignment: true, assigned: 50 }),
    destination('movement', 20, { hasActivity: true }),
  ])
  assert.equal(grouped.find((group) => group.id === 'rollover')?.activePeriodActivity, false)
  assert.equal(grouped.find((group) => group.id === 'assigned')?.activePeriodActivity, true)
  assert.equal(grouped.find((group) => group.id === 'movement')?.activePeriodActivity, true)
})

test('historical activity stays relevant but requires both an active account and an active pocket to count this period', () => {
  const grouped = groupDashboardAccounts([
    account('closed-account', false),
    account('closed-pocket'),
    account('current'),
  ], [
    destination('closed-account', 0, { hasActivity: true }),
    destination('closed-pocket', 0, { hasActivity: true, isActive: false }),
    destination('current', 0, { hasActivity: true }),
  ])

  assert.deepEqual(grouped.map(({ id, relevant, activePeriodActivity }) => ({
    id, relevant, activePeriodActivity,
  })), [
    { id: 'current', relevant: true, activePeriodActivity: true },
    { id: 'closed-pocket', relevant: true, activePeriodActivity: false },
    { id: 'closed-account', relevant: true, activePeriodActivity: false },
  ])
})
