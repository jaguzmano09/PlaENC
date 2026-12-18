import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { openTelegramDraft, sealTelegramDraft } from './draft-envelope.ts'

test('encrypts all draft fields and binds each envelope to its owner', () => {
  const draft = { capture: { amount: 4200, description: 'Almuerzo' }, option_ids: ['confirm'] }
  const first = sealTelegramDraft('a'.repeat(32), 'owner-a', draft)
  const second = sealTelegramDraft('a'.repeat(32), 'owner-a', draft)
  assert.ok(!JSON.stringify(first).includes('Almuerzo'))
  assert.ok(!JSON.stringify(first).includes('4200'))
  assert.notEqual(first.commitment, second.commitment)
  assert.deepEqual(openTelegramDraft('a'.repeat(32), 'owner-a', first).draft, draft)
  assert.throws(() => openTelegramDraft('a'.repeat(32), 'owner-b', first))
  assert.throws(() => openTelegramDraft('b'.repeat(32), 'owner-a', first))
  assert.throws(() => openTelegramDraft('a'.repeat(32), 'owner-a', { ...first, commitment: '0'.repeat(64) }))
})
