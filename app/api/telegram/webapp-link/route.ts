import { createServiceRoleClient } from '@/lib/supabase/server'
import { getTelegramConfiguration, keyedDigest } from '@/lib/telegram/security'
import { sendTelegramWelcome } from '@/lib/telegram/messages'
import { verifyTelegramWebAppInitData } from '@/lib/telegram/webapp'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_BODY_BYTES = 12 * 1024

function json(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const config = getTelegramConfiguration()
  if (!config || !config.linkingEnabled) return json({ ok: false, status: 'unavailable' }, 503)

  let body: unknown
  try {
    const raw = await request.text()
    if (raw.length > MAX_BODY_BYTES) return json({ ok: false, status: 'invalid' }, 400)
    body = JSON.parse(raw)
  } catch { return json({ ok: false, status: 'invalid' }, 400) }

  const initData = typeof body === 'object' && body !== null && 'initData' in body
    ? (body as { initData?: unknown }).initData
    : undefined
  if (typeof initData !== 'string') return json({ ok: false, status: 'invalid' }, 400)

  const verification = verifyTelegramWebAppInitData(initData, config.botToken)
  if (!verification.ok) {
    const status = verification.reason === 'expired' ? 'expired'
      : verification.reason === 'missing_token' ? 'no_token' : 'invalid'
    return json({ ok: false, status }, 400)
  }

  const { data, error } = await createServiceRoleClient().rpc('link_telegram_account_by_token', {
    p_token_hash: keyedDigest(config.linkSecret, verification.startParam),
    p_chat_hash: keyedDigest(config.chatHashSecret, verification.userId),
  })
  if (error) {
    console.error('telegram_webapp_link_rpc_failed')
    return json({ ok: false, status: 'unavailable' }, 503)
  }
  if (data === 'linked') {
    await sendTelegramWelcome(config.botToken, verification.userId, config.expenseCaptureEnabled)
    return json({ ok: true, status: 'linked' })
  }
  if (data === 'chat_in_use') return json({ ok: false, status: 'chat_in_use' }, 409)
  if (data === 'account_already_linked') return json({ ok: false, status: 'account_already_linked' }, 409)
  return json({ ok: false, status: 'invalid' }, 400)
}
