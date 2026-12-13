import { strict as assert } from 'node:assert'
import { createHmac } from 'node:crypto'
import { test } from 'node:test'
import { hasValidPortfolioCronSignature } from './portfolio-cron-auth.ts'

const secret = 'synthetic-cron-secret-for-test-only'
const timestamp = '1797180696'
const signature = createHmac('sha256', secret).update(timestamp).digest('hex')

test('accepts a recent HMAC signature and rejects invalid or expired requests', () => {
  assert.equal(hasValidPortfolioCronSignature(timestamp, signature, secret, Number(timestamp)), true)
  assert.equal(hasValidPortfolioCronSignature(timestamp, '0'.repeat(64), secret, Number(timestamp)), false)
  assert.equal(hasValidPortfolioCronSignature(timestamp, signature, undefined, Number(timestamp)), false)
  assert.equal(hasValidPortfolioCronSignature(timestamp, signature, secret, Number(timestamp) + 301), false)
  assert.equal(hasValidPortfolioCronSignature('not-a-time', signature, secret, Number(timestamp)), false)
})
