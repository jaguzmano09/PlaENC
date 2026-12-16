import { strict as assert } from 'node:assert'
import { createHmac } from 'node:crypto'
import { describe, test } from 'node:test'
import { verifyTelegramWebAppInitData } from './webapp.ts'

const BOT_TOKEN = '123456789:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
const NOW = 1_800_000_000
const START_PARAM = 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6'

function sign(fields: Record<string, string>, token = BOT_TOKEN) {
  const dataCheckString = Object.keys(fields).sort().map((key) => `${key}=${fields[key]}`).join('\n')
  const secretKey = createHmac('sha256', 'WebAppData').update(token).digest()
  return createHmac('sha256', secretKey).update(dataCheckString).digest('hex')
}

function initData(fields: Record<string, string>, token = BOT_TOKEN) {
  const hash = sign(fields, token)
  return new URLSearchParams({ ...fields, hash }).toString()
}

const baseFields = {
  auth_date: String(NOW - 30),
  query_id: 'AAHdF6IQAAAAAN0XohDhrOrc',
  start_param: START_PARAM,
  user: JSON.stringify({ id: 123456789, first_name: 'Ana', username: 'ana' }),
}

describe('verifyTelegramWebAppInitData', () => {
  test('accepts valid initData signed with the bot token', () => {
    const result = verifyTelegramWebAppInitData(initData(baseFields), BOT_TOKEN, NOW)
    assert.deepEqual(result, { ok: true, userId: '123456789', startParam: START_PARAM })
  })

  test('includes the signature field in the signed data', () => {
    const fields = { ...baseFields, signature: 'abc_DEF-123' }
    const result = verifyTelegramWebAppInitData(initData(fields), BOT_TOKEN, NOW)
    assert.deepEqual(result, { ok: true, userId: '123456789', startParam: START_PARAM })
  })

  test('rejects a tampered field', () => {
    const raw = initData(baseFields).replace('123456789', '999999999')
    assert.deepEqual(verifyTelegramWebAppInitData(raw, BOT_TOKEN, NOW), { ok: false, reason: 'invalid' })
  })

  test('rejects initData signed with another bot token', () => {
    const raw = initData(baseFields, '987654321:BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB')
    assert.deepEqual(verifyTelegramWebAppInitData(raw, BOT_TOKEN, NOW), { ok: false, reason: 'invalid' })
  })

  test('rejects a stale auth_date', () => {
    const fields = { ...baseFields, auth_date: String(NOW - 3600) }
    assert.deepEqual(verifyTelegramWebAppInitData(initData(fields), BOT_TOKEN, NOW), { ok: false, reason: 'expired' })
  })

  test('rejects a missing hash', () => {
    const raw = new URLSearchParams(baseFields).toString()
    assert.deepEqual(verifyTelegramWebAppInitData(raw, BOT_TOKEN, NOW), { ok: false, reason: 'invalid' })
  })

  test('reports a missing start_param token', () => {
    const fields = { ...baseFields }
    delete (fields as Partial<typeof fields>).start_param
    assert.deepEqual(verifyTelegramWebAppInitData(initData(fields), BOT_TOKEN, NOW), { ok: false, reason: 'missing_token' })
  })

  test('rejects a malformed start_param token', () => {
    const fields = { ...baseFields, start_param: 'short' }
    assert.deepEqual(verifyTelegramWebAppInitData(initData(fields), BOT_TOKEN, NOW), { ok: false, reason: 'invalid' })
  })

  test('rejects duplicated fields', () => {
    const raw = `${initData(baseFields)}&auth_date=${NOW}`
    assert.deepEqual(verifyTelegramWebAppInitData(raw, BOT_TOKEN, NOW), { ok: false, reason: 'invalid' })
  })
})
