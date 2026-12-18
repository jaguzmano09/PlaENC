import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { planShareRefresh } from './share-refresh-plan.ts'

test('only selected positions are attempted and unchanged prices rotate through the queue', () => {
  const quote = {quoteTime:'2026-12-17T18:00:00Z', unitPrice:100, previousTime:'2026-12-17T18:00:00Z'}
  assert.equal(planShareRefresh({...quote, selected:false}), 'skip')
  assert.equal(planShareRefresh({...quote, selected:true}), 'unchanged')
  assert.equal(planShareRefresh({...quote, selected:true, previousTime:'2026-12-16T18:00:00Z'}), 'update')
  assert.equal(planShareRefresh({...quote, selected:true, quoteTime:'invalid'}), 'missing')
  assert.equal(planShareRefresh({...quote, selected:true, unitPrice:0}), 'missing')
})
