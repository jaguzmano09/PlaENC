import 'server-only'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

// Telegram Login Widget signs the payload with HMAC-SHA256 where the key is
// SHA256(bot_token). The signed string is every received field except `hash`,
// sorted by name and joined with newlines.
const MAX_AUTH_AGE_SECONDS = 10 * 60

export type TelegramLoginResult = { ok: true; userId: string } | { ok: false; reason: 'invalid' | 'expired' }

export function verifyTelegramLogin(
  params: Record<string, string | undefined>,
  botToken: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): TelegramLoginResult {
  const hash = params.hash
  const userId = params.id
  const authDate = Number(params.auth_date)
  if (!hash || !/^[a-f0-9]{64}$/i.test(hash) || !userId || !/^\d{1,20}$/.test(userId)) return { ok: false, reason: 'invalid' }
  if (!Number.isSafeInteger(authDate) || authDate <= 0) return { ok: false, reason: 'invalid' }
  if (nowSeconds - authDate > MAX_AUTH_AGE_SECONDS) return { ok: false, reason: 'expired' }

  const dataCheckString = Object.keys(params)
    .filter((key) => key !== 'hash' && params[key] !== undefined)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('\n')
  const secretKey = createHash('sha256').update(botToken).digest()
  const expected = createHmac('sha256', secretKey).update(dataCheckString).digest()
  const provided = Buffer.from(hash, 'hex')
  if (provided.length !== expected.length || !timingSafeEqual(expected, provided)) return { ok: false, reason: 'invalid' }
  return { ok: true, userId }
}
