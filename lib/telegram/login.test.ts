import { strict as assert } from 'node:assert'
import { createHash, createHmac } from 'node:crypto'
import { describe, test } from 'node:test'
import { verifyTelegramLogin } from './login.ts'

const BOT_TOKEN = '123456789:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
const NOW = 1_800_000_000

function sign(fields: Record<string, string>, token = BOT_TOKEN) {
  const dataCheckString = Object.keys(fields).sort().map((key) => `${key}=${fields[key]}`).join('\n')
  const secretKey = createHash('sha256').update(token).digest()
  return createHmac('sha256', secretKey).update(dataCheckString).digest('hex')
}

const baseFields = {
  id: '123456789',
  first_name: 'Ana',
  username: 'ana',
  auth_date: String(NOW - 30),
}

describe('verifyTelegramLogin', () => {
  test('accepts a payload signed with the bot token', () => {
    const result = verifyTelegramLogin({ ...baseFields, hash: sign(baseFields) }, BOT_TOKEN, NOW)
    assert.deepEqual(result, { ok: true, userId: '123456789' })
  })

  test('rejects a tampered field', () => {
    const hash = sign(baseFields)
    const result = verifyTelegramLogin({ ...baseFields, id: '999', hash }, BOT_TOKEN, NOW)
    assert.deepEqual(result, { ok: false, reason: 'invalid' })
  })

  test('rejects a payload signed with another bot token', () => {
    const hash = sign(baseFields, '987654321:BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB')
    const result = verifyTelegramLogin({ ...baseFields, hash }, BOT_TOKEN, NOW)
    assert.deepEqual(result, { ok: false, reason: 'invalid' })
  })

  test('rejects a stale auth_date', () => {
    const stale = { ...baseFields, auth_date: String(NOW - 3600) }
    const result = verifyTelegramLogin({ ...stale, hash: sign(stale) }, BOT_TOKEN, NOW)
    assert.deepEqual(result, { ok: false, reason: 'expired' })
  })

  test('rejects a missing hash', () => {
    assert.deepEqual(verifyTelegramLogin({ ...baseFields }, BOT_TOKEN, NOW), { ok: false, reason: 'invalid' })
  })

  test('rejects a non numeric user id', () => {
    const invalid = { ...baseFields, id: 'abc' }
    const result = verifyTelegramLogin({ ...invalid, hash: sign(invalid) }, BOT_TOKEN, NOW)
    assert.deepEqual(result, { ok: false, reason: 'invalid' })
  })

  test('ignores undefined optional fields when building the signed string', () => {
    const fields = { id: '42', first_name: 'Luis', auth_date: String(NOW - 10) }
    const result = verifyTelegramLogin({ ...fields, last_name: undefined, hash: sign(fields) }, BOT_TOKEN, NOW)
    assert.deepEqual(result, { ok: true, userId: '42' })
  })
})
