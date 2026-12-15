import { strict as assert } from 'node:assert'
import { describe, test, afterEach } from 'node:test'
import { getTelegramConfiguration, keyedDigest, constantTimeTextEqual } from './security.ts'

const originalEnv = { ...process.env }

function setEnv(vars: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(vars)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
}

describe('getTelegramConfiguration', () => {
  test('returns null when required variables are missing', () => {
    setEnv({})
    assert.equal(getTelegramConfiguration(), null)
  })

  test('returns null when botToken is too short', () => {
    setEnv({
      TELEGRAM_BOT_TOKEN: 'short',
      TELEGRAM_BOT_USERNAME: 'mybot',
      TELEGRAM_WEBHOOK_SECRET: 'a'.repeat(32),
      TELEGRAM_LINK_SECRET: 'b'.repeat(32),
      TELEGRAM_CHAT_HASH_SECRET: 'c'.repeat(32),
    })
    assert.equal(getTelegramConfiguration(), null)
  })

  test('returns null when username has invalid characters', () => {
    setEnv({
      TELEGRAM_BOT_TOKEN: 'a'.repeat(40),
      TELEGRAM_BOT_USERNAME: 'my-bot!',
      TELEGRAM_WEBHOOK_SECRET: 'a'.repeat(32),
      TELEGRAM_LINK_SECRET: 'b'.repeat(32),
      TELEGRAM_CHAT_HASH_SECRET: 'c'.repeat(32),
    })
    assert.equal(getTelegramConfiguration(), null)
  })

  test('returns configuration when all variables are valid', () => {
    setEnv({
      TELEGRAM_BOT_TOKEN: 'a'.repeat(40),
      TELEGRAM_BOT_USERNAME: 'my_bot',
      TELEGRAM_WEBHOOK_SECRET: 'a'.repeat(32),
      TELEGRAM_LINK_SECRET: 'b'.repeat(32),
      TELEGRAM_CHAT_HASH_SECRET: 'c'.repeat(32),
      TELEGRAM_EXPENSE_CAPTURE_ENABLED: 'true',
      TELEGRAM_LINKING_ENABLED: 'true',
    })
    const config = getTelegramConfiguration()
    assert.equal(config?.botToken, 'a'.repeat(40))
    assert.equal(config?.botUsername, 'my_bot')
    assert.equal(config?.expenseCaptureEnabled, true)
    assert.equal(config?.linkingEnabled, true)
  })

  test('keeps linking and capture disabled unless their explicit gates are enabled', () => {
    setEnv({
      TELEGRAM_BOT_TOKEN: 'a'.repeat(40), TELEGRAM_BOT_USERNAME: 'my_bot',
      TELEGRAM_WEBHOOK_SECRET: 'a'.repeat(32), TELEGRAM_LINK_SECRET: 'b'.repeat(32), TELEGRAM_CHAT_HASH_SECRET: 'c'.repeat(32),
      TELEGRAM_EXPENSE_CAPTURE_ENABLED: 'true', TELEGRAM_LINKING_ENABLED: 'false',
    })
    const config = getTelegramConfiguration()
    assert.equal(config?.linkingEnabled, false)
    assert.equal(config?.expenseCaptureEnabled, false)
  })

  test('rejects webhook secrets outside the Bot API character set', () => {
    setEnv({
      TELEGRAM_BOT_TOKEN: 'a'.repeat(40), TELEGRAM_BOT_USERNAME: 'my_bot',
      TELEGRAM_WEBHOOK_SECRET: `${'a'.repeat(31)}!`, TELEGRAM_LINK_SECRET: 'b'.repeat(32), TELEGRAM_CHAT_HASH_SECRET: 'c'.repeat(32),
    })
    assert.equal(getTelegramConfiguration(), null)
  })

  test('strips leading @ from username', () => {
    setEnv({
      TELEGRAM_BOT_TOKEN: 'a'.repeat(40),
      TELEGRAM_BOT_USERNAME: '@my_bot',
      TELEGRAM_WEBHOOK_SECRET: 'a'.repeat(32),
      TELEGRAM_LINK_SECRET: 'b'.repeat(32),
      TELEGRAM_CHAT_HASH_SECRET: 'c'.repeat(32),
    })
    const config = getTelegramConfiguration()
    assert.equal(config?.botUsername, 'my_bot')
  })

  afterEach(() => {
    process.env = { ...originalEnv }
  })
})

describe('keyedDigest', () => {
  test('produces deterministic sha256 hmac', () => {
    const d1 = keyedDigest('secret', 'value')
    const d2 = keyedDigest('secret', 'value')
    assert.equal(d1, d2)
    assert.equal(d1.length, 64)
  })

  test('produces different output for different inputs', () => {
    assert.notEqual(keyedDigest('secret', 'a'), keyedDigest('secret', 'b'))
  })
})

describe('constantTimeTextEqual', () => {
  test('returns true for equal strings', () => {
    assert.equal(constantTimeTextEqual('abc', 'abc'), true)
  })

  test('returns false for different strings', () => {
    assert.equal(constantTimeTextEqual('abc', 'abd'), false)
  })

  test('returns false for different lengths', () => {
    assert.equal(constantTimeTextEqual('abc', 'abcd'), false)
  })

  test('returns false for empty vs non-empty', () => {
    assert.equal(constantTimeTextEqual('', 'a'), false)
  })
})
