import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { protectReplacementDraft, readReplacementDraft } from './replacement-draft.ts'
import { encryptTelegramReply } from './reply-cache.ts'

test('encrypts replacement text and rejects a different key', () => {
  const original = { text: 'Gasté 1000 en café', previous_options: ['confirm'] }
  const protectedDraft = protectReplacementDraft('a'.repeat(32), 'owner-a', original)
  assert.ok(!JSON.stringify(protectedDraft).includes(original.text))
  assert.deepEqual(readReplacementDraft('a'.repeat(32), 'owner-a', protectedDraft), original)
  assert.equal(readReplacementDraft('a'.repeat(32), 'owner-b', protectedDraft), null)
  assert.equal(readReplacementDraft('b'.repeat(32), 'owner-a', protectedDraft), null)
  assert.equal(readReplacementDraft('a'.repeat(32), 'owner-a', { ...protectedDraft, owner_envelope: 'invalid' }), null)
})

test('continues reading unexpired legacy drafts', () => {
  const legacy = { text: 'Gasté 1000 en café', previous_options: ['confirm'] }
  assert.deepEqual(readReplacementDraft('a'.repeat(32), 'owner-a', legacy), legacy)
  assert.deepEqual(readReplacementDraft('a'.repeat(32), 'owner-a', { text_envelope: encryptTelegramReply('a'.repeat(32), legacy.text), previous_options: legacy.previous_options }), legacy)
})
