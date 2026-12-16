import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'

// Telegram Mini Apps sign initData with HMAC-SHA256 where the key is
// HMAC_SHA256(key="WebAppData", message=bot_token). Every received field except
// `hash` (including `signature`) belongs to the data-check-string.
const MAX_AUTH_AGE_SECONDS = 15 * 60
const START_PARAM_PATTERN = /^[A-Za-z0-9_-]{16,64}$/

export type TelegramWebAppResult =
  | { ok: true; userId: string; startParam: string }
  | { ok: false; reason: 'invalid' | 'expired' | 'missing_token' }

function parseInitData(raw: string): Record<string, string> | null {
  if (!raw || raw.length > 8192) return null
  const fields: Record<string, string> = {}
  for (const pair of raw.split('&')) {
    if (!pair) continue
    const separator = pair.indexOf('=')
    if (separator <= 0) return null
    let key: string
    let value: string
    try {
      key = decodeURIComponent(pair.slice(0, separator))
      value = decodeURIComponent(pair.slice(separator + 1))
    } catch { return null }
    if (!key || key.includes('=') || key.includes('\n') || value.includes('\n')) return null
    if (key in fields) return null
    fields[key] = value
  }
  return fields
}

export function verifyTelegramWebAppInitData(
  initData: string,
  botToken: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): TelegramWebAppResult {
  const fields = parseInitData(initData)
  if (!fields) return { ok: false, reason: 'invalid' }
  const hash = fields.hash
  if (!hash || !/^[a-f0-9]{64}$/i.test(hash)) return { ok: false, reason: 'invalid' }

  const dataCheckString = Object.keys(fields)
    .filter((key) => key !== 'hash')
    .sort()
    .map((key) => `${key}=${fields[key]}`)
    .join('\n')
  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest()
  const expected = createHmac('sha256', secretKey).update(dataCheckString).digest()
  const provided = Buffer.from(hash, 'hex')
  if (provided.length !== expected.length || !timingSafeEqual(expected, provided)) {
    return { ok: false, reason: 'invalid' }
  }

  const authDate = Number(fields.auth_date)
  if (!Number.isSafeInteger(authDate) || authDate <= 0) return { ok: false, reason: 'invalid' }
  if (nowSeconds - authDate > MAX_AUTH_AGE_SECONDS) return { ok: false, reason: 'expired' }
  if (authDate > nowSeconds + 60) return { ok: false, reason: 'invalid' }

  let userId: string
  try {
    const user = JSON.parse(fields.user ?? '') as { id?: unknown }
    if (typeof user?.id === 'number' && Number.isSafeInteger(user.id) && user.id > 0) userId = String(user.id)
    else if (typeof user?.id === 'string' && /^\d{1,20}$/.test(user.id)) userId = user.id
    else return { ok: false, reason: 'invalid' }
  } catch { return { ok: false, reason: 'invalid' } }

  const startParam = fields.start_param
  if (!startParam) return { ok: false, reason: 'missing_token' }
  if (!START_PARAM_PATTERN.test(startParam)) return { ok: false, reason: 'invalid' }

  return { ok: true, userId, startParam }
}
