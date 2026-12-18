import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { protectReplacementDraft, readReplacementDraft } from './replacement-draft.ts'

test('encrypts replacement text and rejects a different key', () => {
  const original = { text: 'Gasté 1000 en café', previous_options: ['confirm'] }
  const protectedDraft = protectReplacementDraft('a'.repeat(32), original)
  assert.ok(!JSON.stringify(protectedDraft).includes(original.text))
  assert.deepEqual(readReplacementDraft('a'.repeat(32), protectedDraft), original)
  assert.equal(readReplacementDraft('b'.repeat(32), protectedDraft), null)
  assert.equal(readReplacementDraft('a'.repeat(32), { ...protectedDraft, text_envelope: 'invalid' }), null)
})

test('continues reading unexpired legacy drafts', () => {
  const legacy = { text: 'Gasté 1000 en café', previous_options: ['confirm'] }
  assert.deepEqual(readReplacementDraft('a'.repeat(32), legacy), legacy)
})
