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


test('inactive pockets keep historical totals but cannot create current-period activity', () => {
  const grouped = groupDashboardAccounts([account('current'), account('historical')], [
    destination('historical', -25, { id: 'old-pocket', isActive: false, hasActivity: true, hasPeriodAssignment: true }),
    destination('historical', 0, { id: 'quiet-pocket', hasBudget: true }),
    destination('current', 10, { hasPeriodAssignment: true, hasBudget: true }),
  ])
  assert.deepEqual(grouped.map((group) => group.id), ['current', 'historical'])
  assert.equal(grouped[0].activePeriodActivity, true)
  assert.equal(grouped[1].activePeriodActivity, false)
  assert.equal(grouped[1].relevant, true)
  assert.equal(grouped[1].available, -25)
  assert.equal(grouped[1].partial, false)
})

test('accounts without destinations remain unallocated and orphan destinations are ignored', () => {
  const grouped = groupDashboardAccounts([account('empty')], [
    destination('unknown', 500, { hasBudget: true, hasActivity: true }),
  ])
  assert.equal(grouped.length, 1)
  assert.equal(grouped[0].id, 'empty')
  assert.deepEqual(grouped[0].destinations, [])
  assert.equal(grouped[0].available, null)
  assert.equal(grouped[0].partial, false)
  assert.equal(grouped[0].activePeriodActivity, false)
  assert.equal(grouped[0].relevant, false)
})
