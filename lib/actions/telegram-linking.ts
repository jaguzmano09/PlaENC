'use server'

import { randomInt } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { keyedDigest, getTelegramConfiguration } from '@/lib/telegram/security'
import { TELEGRAM_CONSENT_VERSION } from '@/lib/telegram/constants'

export type TelegramLinkResult = { ok: true; botLink: string; code: string; expiresAt: string } | { ok: false; message: string }

async function ensureTelegramWebhook(botToken: string, webhookSecret: string) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
  if (!siteUrl) return false
  let webhookUrl: URL
  try { webhookUrl = new URL('/api/telegram/webhook', siteUrl) } catch { return false }
  if (webhookUrl.protocol !== 'https:' || !['plaenc.vercel.app', 'control-de-gastos-personales-nine.vercel.app'].includes(webhookUrl.hostname)) return false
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

export async function startTelegramLink(consentVersion: string): Promise<TelegramLinkResult> {
  const session = await createClient()
  const { data: { user } } = await session.auth.getUser()
  if (!user) return { ok: false, message: 'Inicia sesión para vincular Telegram.' }
  if (consentVersion !== TELEGRAM_CONSENT_VERSION) return { ok: false, message: 'Revisa y acepta el aviso de privacidad antes de vincular.' }
  const config = getTelegramConfiguration()
  if (!config) return { ok: false, message: 'Telegram aún no está configurado en PlaENC.' }
  if (!config.linkingEnabled) return { ok: false, message: 'La vinculación con Telegram aún no está disponible.' }
  if (!await ensureTelegramWebhook(config.botToken, config.webhookSecret)) return { ok: false, message: 'No pudimos conectar el bot con PlaENC. Revisa el webhook y vuelve a intentarlo.' }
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
    if (error) return { ok: false, message: 'No pudimos crear el enlace. Inténtalo más tarde.' }
    if (!data) return { ok: false, message: 'Espera un minuto antes de solicitar otro enlace.' }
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
