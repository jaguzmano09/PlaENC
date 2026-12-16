'use server'

import { randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { getTelegramConfiguration, keyedDigest, telegramPublicUrl } from '@/lib/telegram/security'
import { TELEGRAM_CONSENT_VERSION, TELEGRAM_MINI_APP_SHORT_NAME } from '@/lib/telegram/constants'

export type TelegramLinkResult =
  | { ok: true; appUrl: string; expiresAt: string }
  | { ok: false; message: string }

// The consent window matches the challenge lifetime enforced by the database.
const CONSENT_TTL_MS = 15 * 60_000

async function ensureTelegramWebhook(botToken: string, webhookSecret: string) {
  const webhookUrl = telegramPublicUrl('/api/telegram/webhook')
  if (!webhookUrl) return false
  try {
    const response = await fetch(`https://api.telegram.org/bot${botToken}/setWebhook`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: webhookUrl.toString(), secret_token: webhookSecret, allowed_updates: ['message', 'callback_query'] }),
      signal: AbortSignal.timeout(8000), cache: 'no-store',
    })
    const result = await response.json() as { ok?: boolean }
    return response.ok && result.ok === true
  } catch { return false }
}

// Records the accepted privacy notice and issues a one-time token for the
// Telegram Mini App deep link. The same challenge also authorizes the Telegram
// Login Widget fallback, which only requires an active consent challenge.
export async function startTelegramLink(consentVersion: string): Promise<TelegramLinkResult> {
  const session = await createClient()
  const { data: { user } } = await session.auth.getUser()
  if (!user) return { ok: false, message: 'Inicia sesión para vincular Telegram.' }
  if (consentVersion !== TELEGRAM_CONSENT_VERSION) return { ok: false, message: 'Revisa y acepta el aviso de privacidad antes de vincular.' }
  const config = getTelegramConfiguration()
  if (!config) return { ok: false, message: 'Telegram aún no está configurado en PlaENC.' }
  if (!config.linkingEnabled) return { ok: false, message: 'La vinculación con Telegram aún no está disponible.' }
  if (!telegramPublicUrl('/api/telegram/login') || !telegramPublicUrl('/api/telegram/webhook')) {
    return { ok: false, message: 'La vinculación con Telegram solo funciona en el dominio de producción de PlaENC.' }
  }
  if (!await ensureTelegramWebhook(config.botToken, config.webhookSecret)) {
    return { ok: false, message: 'No pudimos conectar el bot con PlaENC. Revisa el webhook y vuelve a intentarlo.' }
  }
  const service = createServiceRoleClient()
  const { data: existing, error: lookupError } = await service.from('telegram_connections').select('user_id').eq('user_id', user.id).maybeSingle()
  if (lookupError) return { ok: false, message: 'No pudimos consultar la conexión. Inténtalo de nuevo.' }
  if (existing) return { ok: false, message: 'Ya hay una cuenta de Telegram vinculada. Desvincúlala antes de conectar otra.' }

  const token = randomBytes(24).toString('base64url')
  const expiresAt = new Date(Date.now() + CONSENT_TTL_MS).toISOString()
  const { data, error } = await service.rpc('record_telegram_consent', {
    p_user_id: user.id,
    p_code_hash: keyedDigest(config.linkSecret, token),
    p_consent_version: consentVersion,
    p_expires_at: expiresAt,
  })
  if (error || !data) return { ok: false, message: 'No pudimos registrar tu autorización. Inténtalo más tarde.' }
  const appUrl = `https://t.me/${config.botUsername}/${TELEGRAM_MINI_APP_SHORT_NAME}?startapp=${token}`
  return { ok: true, appUrl, expiresAt }
}

export async function unlinkTelegram(): Promise<{ ok: boolean; message: string }> {
  const session = await createClient()
  const { data: { user } } = await session.auth.getUser()
  if (!user) return { ok: false, message: 'Inicia sesión para administrar esta conexión.' }
  const { data, error } = await createServiceRoleClient().rpc('unlink_telegram_chat', { p_user_id: user.id })
  if (error || !data) return { ok: false, message: 'No pudimos desvincular Telegram. Inténtalo de nuevo.' }
  revalidatePath('/revision/telegram')
  revalidatePath('/revision')
  return { ok: true, message: 'Telegram quedó desvinculado y se eliminaron los borradores pendientes.' }
}
