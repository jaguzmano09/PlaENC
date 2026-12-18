import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { validManualActivity } from './manual-activity-validation.ts'

const valid = { broker: 'Broker', asset: 'ETF', movement: 'sell', date: '2026-12-18', today: '2026-12-18', currency: 'USD', amount: '125.25', quantity: '1.5', soldCost: '100' }

test('accepts an identifiable sale with valid amounts', () => assert.equal(validManualActivity(valid), true))
test('rejects invalid dates, quantities and unsupported costs', () => {
  for (const change of [
    {date:'2026-02-30'}, {date:'2026-12-19'}, {amount:'Infinity'}, {amount:'0.0000001'},
    {quantity:'-1'}, {quantity:'NaN'}, {movement:'dividend', quantity:'2'},
    {movement:'buy', soldCost:'10'}, {broker:''}, {asset:'x'.repeat(121)},
  ]) assert.equal(validManualActivity({...valid, ...change}), false)
})
