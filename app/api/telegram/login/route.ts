import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { getTelegramConfiguration, keyedDigest } from '@/lib/telegram/security'
import { sendTelegramWelcome } from '@/lib/telegram/messages'
import { verifyTelegramLogin } from '@/lib/telegram/login'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const redirectWith = (status: string) => Response.redirect(new URL(`/revision/telegram?telegram=${status}`, url.origin), 303)

  const config = getTelegramConfiguration()
  if (!config || !config.linkingEnabled) return redirectWith('unavailable')

  const params: Record<string, string> = {}
  url.searchParams.forEach((value, key) => { params[key] = value })
  const verification = verifyTelegramLogin(params, config.botToken)
  if (!verification.ok) return redirectWith(verification.reason === 'expired' ? 'expired' : 'invalid')

  const session = await createClient()
  const { data: { user } } = await session.auth.getUser()
  if (!user) return redirectWith('session')

  const chatHash = keyedDigest(config.chatHashSecret, verification.userId)
  const { data, error } = await createServiceRoleClient().rpc('link_telegram_account', {
    p_user_id: user.id,
    p_chat_hash: chatHash,
  })
  if (error) return redirectWith('unavailable')
  if (data === 'linked') {
    await sendTelegramWelcome(config.botToken, verification.userId, config.expenseCaptureEnabled)
    return redirectWith('linked')
  }
  if (data === 'chat_in_use') return redirectWith('chat_in_use')
  if (data === 'no_consent') return redirectWith('consent')
  return redirectWith('invalid')
}
