'use server'

import { randomBytes, randomInt } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { getTelegramConfiguration, keyedDigest, telegramPublicUrl } from '@/lib/telegram/security'
import { TELEGRAM_CONSENT_VERSION } from '@/lib/telegram/constants'

export type TelegramConsentResult = { ok: true; expiresAt: string } | { ok: false; message: string }
export type TelegramCodeLinkResult =
  | { ok: true; code: string; expiresAt: string; botLink: string }
  | { ok: false; message: string }

// The consent window matches the challenge lifetime enforced by the database.
const CONSENT_TTL_MS = 15 * 60_000

async function ensureTelegramWebhook(botToken: string, webhookSecret: string) {
  const webhookUrl = telegramPublicUrl('/api/telegram/webhook')
  if (!webhookUrl) return false
  try {
    const response = await fetch(`https://api.telegram.org/bot${botToken}/setWebhook`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: webhookUrl.toString(), secret_token: webhookSecret, allowed_updates: ['message'] }),
      signal: AbortSignal.timeout(8000), cache: 'no-store',
    })
    const result = await response.json() as { ok?: boolean }
    return response.ok && result.ok === true
  } catch { return false }
}

// Linking no longer depends on a code typed into the chat: the Telegram Login
// Widget proves ownership of the chat, so we only need to record the accepted
// privacy notice before the widget redirects back to /api/telegram/login.
export async function recordTelegramConsent(consentVersion: string): Promise<TelegramConsentResult> {
  const session = await createClient()
  const { data: { user } } = await session.auth.getUser()
  if (!user) return { ok: false, message: 'Inicia sesión para vincular Telegram.' }
  if (consentVersion !== TELEGRAM_CONSENT_VERSION) return { ok: false, message: 'Revisa y acepta el aviso de privacidad antes de vincular.' }
  const config = getTelegramConfiguration()
  if (!config) return { ok: false, message: 'Telegram aún no está configurado en PlaENC.' }
  if (!config.linkingEnabled) return { ok: false, message: 'La vinculación con Telegram aún no está disponible.' }
  if (!telegramPublicUrl('/api/telegram/login')) {
    return { ok: false, message: 'La vinculación con Telegram solo funciona en el dominio de producción de PlaENC.' }
  }
  if (!await ensureTelegramWebhook(config.botToken, config.webhookSecret)) {
    return { ok: false, message: 'No pudimos conectar el bot con PlaENC. Revisa el webhook y vuelve a intentarlo.' }
  }
  const service = createServiceRoleClient()
  const { data: existing, error: lookupError } = await service.from('telegram_connections').select('user_id').eq('user_id', user.id).maybeSingle()
  if (lookupError) return { ok: false, message: 'No pudimos consultar la conexión. Inténtalo de nuevo.' }
  if (existing) return { ok: false, message: 'Ya hay una cuenta de Telegram vinculada. Desvincúlala antes de conectar otra.' }

  const expiresAt = new Date(Date.now() + CONSENT_TTL_MS).toISOString()
  // The challenge still stores a code hash for schema compatibility, but the
  // value is random and never shown, so it cannot be used to link by chat.
  const { data, error } = await service.rpc('record_telegram_consent', {
    p_user_id: user.id,
    p_code_hash: randomBytes(32).toString('hex'),
    p_consent_version: consentVersion,
    p_expires_at: expiresAt,
  })
  if (error || !data) return { ok: false, message: 'No pudimos registrar tu autorización. Inténtalo más tarde.' }
  return { ok: true, expiresAt }
}

// Fallback for members whose Telegram client cannot receive the login code.
// It issues a one-time code that must be sent to the private bot chat.
export async function startTelegramLinkCode(consentVersion: string): Promise<TelegramCodeLinkResult> {
  const session = await createClient()
  const { data: { user } } = await session.auth.getUser()
  if (!user) return { ok: false, message: 'Inicia sesión para vincular Telegram.' }
  if (consentVersion !== TELEGRAM_CONSENT_VERSION) return { ok: false, message: 'Revisa y acepta el aviso de privacidad antes de vincular.' }
  const config = getTelegramConfiguration()
  if (!config) return { ok: false, message: 'Telegram aún no está configurado en PlaENC.' }
  if (!config.linkingEnabled) return { ok: false, message: 'La vinculación con Telegram aún no está disponible.' }
  if (!await ensureTelegramWebhook(config.botToken, config.webhookSecret)) {
    return { ok: false, message: 'No pudimos conectar el bot con PlaENC. Revisa el webhook y vuelve a intentarlo.' }
  }
  const service = createServiceRoleClient()
  const { data: existing, error: lookupError } = await service.from('telegram_connections').select('user_id').eq('user_id', user.id).maybeSingle()
  if (lookupError) return { ok: false, message: 'No pudimos consultar la conexión. Inténtalo de nuevo.' }
  if (existing) return { ok: false, message: 'Ya hay una cuenta de Telegram vinculada. Desvincúlala antes de conectar otra.' }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = randomInt(0, 100_000_000).toString().padStart(8, '0')
    const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString()
    const { data, error } = await service.rpc('create_telegram_link_challenge', {
      p_user_id: user.id,
      p_code_hash: keyedDigest(config.linkSecret, code),
      p_expires_at: expiresAt,
      p_consent_version: consentVersion,
    })
    if (error?.code === '23505') continue
    if (error) return { ok: false, message: 'No pudimos crear el código. Inténtalo más tarde.' }
    if (!data) return { ok: false, message: 'Espera un minuto antes de solicitar otro código.' }
    return { ok: true, code, expiresAt, botLink: `https://t.me/${config.botUsername}?start=${code}` }
  }
  return { ok: false, message: 'No pudimos crear un código único. Inténtalo de nuevo.' }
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
