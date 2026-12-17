import { strict as assert } from 'node:assert'
import { describe, test } from 'node:test'
import { decryptTelegramReply, encryptTelegramReply } from './reply-cache.ts'

describe('Telegram reply cache encryption', () => {
  test('round-trips reply text without storing it in plaintext', () => {
    const text = 'Revisa $18.000 en Dale / Mercado'
    const envelope = encryptTelegramReply('a'.repeat(32), text)
    assert.notEqual(envelope, text)
    assert.equal(decryptTelegramReply('a'.repeat(32), envelope), text)
  })

  test('uses a fresh nonce and refuses another key', () => {
    const first = encryptTelegramReply('a'.repeat(32), 'Listo')
    const second = encryptTelegramReply('a'.repeat(32), 'Listo')
    assert.notEqual(first, second)
    assert.throws(() => decryptTelegramReply('b'.repeat(32), first))
  })

  test('rejects malformed and tampered envelopes', () => {
    assert.throws(() => decryptTelegramReply('a'.repeat(32), 'not-an-envelope'))
    const envelope = encryptTelegramReply('a'.repeat(32), 'Listo')
    const parts = envelope.split('.')
    parts[3] = `${parts[3][0] === 'A' ? 'B' : 'A'}${parts[3].slice(1)}`
    assert.throws(() => decryptTelegramReply('a'.repeat(32), parts.join('.')))
  })
})
