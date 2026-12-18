import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { preserveEstimatedFundUnits } from './fund-estimate.ts'

test('keeps the estimate marker until the owner confirms units or changes the source', () => {
  const base = {sameIdentity:true, previousEstimated:true, previousKey:'sfc:123:800:hash', nextKey:'sfc:123:800:hash', confirmedNewUnits:false}
  assert.equal(preserveEstimatedFundUnits(base), true)
  assert.equal(preserveEstimatedFundUnits({...base, confirmedNewUnits:true}), false)
  assert.equal(preserveEstimatedFundUnits({...base, sameIdentity:false}), false)
  assert.equal(preserveEstimatedFundUnits({...base, nextKey:null}), false)
  assert.equal(preserveEstimatedFundUnits({...base, nextKey:'sfc:999:800:hash'}), false)
  assert.equal(preserveEstimatedFundUnits({...base, previousEstimated:false}), false)
})
