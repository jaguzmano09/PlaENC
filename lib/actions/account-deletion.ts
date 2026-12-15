'use server'

import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { revokeGoogleOAuthToken } from '@/lib/gmail/client'
import { decryptTriiTokens } from '@/lib/trii/vault'
import { portfolioProviderAdapters } from '@/lib/portfolio/provider-adapters'

export type DeleteAccountResult = { ok: true; accountClosed: boolean } | { ok: false; error: string }

export async function deleteMyAccount(input: {
  password: string
  confirmation: string
  captchaToken: string
}): Promise<DeleteAccountResult> {
  if (!input || typeof input.password !== 'string' || typeof input.confirmation !== 'string' || typeof input.captchaToken !== 'string'
    || input.confirmation !== 'ELIMINAR' || input.password.length < 1 || input.password.length > 1024 || input.captchaToken.length > 4096) {
    return { ok: false, error: 'Confirma la frase y vuelve a escribir tu contraseña para continuar.' }
  }

  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  if (!siteKey || !input.captchaToken) {
    return { ok: false, error: 'Completa la verificación de seguridad para continuar.' }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return { ok: false, error: 'Tu sesión terminó. Inicia sesión nuevamente.' }

  const { data: reauthenticatedUser, error: authError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: input.password,
    options: { captchaToken: input.captchaToken || undefined },
  })
  if (authError || reauthenticatedUser.user?.id !== user.id) {
    if (!authError && reauthenticatedUser.user?.id !== user.id) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
    }
    return { ok: false, error: 'No pudimos verificar tu contraseña. Revisa tus datos e inténtalo de nuevo.' }
  }

  const service = createServiceRoleClient()
  const { data: connection, error: connectionError } = await service
    .from('gmail_connections')
    .select('refresh_token, access_token')
    .eq('user_id', user.id)
    .maybeSingle()

  if (connectionError) return { ok: false, error: 'No pudimos preparar la desconexión segura de Gmail. Inténtalo más tarde.' }

  const googleToken = connection?.refresh_token || connection?.access_token
  if (googleToken && !(await revokeGoogleOAuthToken(googleToken))) {
    return { ok: false, error: 'No pudimos revocar el acceso de Gmail. Tu cuenta sigue activa; inténtalo más tarde.' }
  }

  const { data: providerConnections, error: triiConnectionError } = await service
    .from('portfolio_provider_connections')
    .select('id, provider, broker_name, token_ciphertext')
    .eq('user_id', user.id)
  if (triiConnectionError) return { ok: false, error: 'No pudimos preparar la desconexión segura de tus brokers. Inténtalo más tarde.' }
  for (const providerConnection of providerConnections ?? []) {
    const adapter = portfolioProviderAdapters[providerConnection.provider]
    if (!adapter) return { ok: false, error: 'Hay un broker conectado que necesita una revocación segura antes de eliminar la cuenta. Contacta soporte privado.' }
    try {
      const tokens = decryptTriiTokens<{ access_token?: string; refresh_token?: string | null }>(providerConnection.token_ciphertext)
      const token = tokens.refresh_token || tokens.access_token
      if (token && (!adapter || !(await adapter.revoke(token)))) return { ok: false, error: `No pudimos revocar el acceso de ${providerConnection.broker_name}. Tu cuenta sigue activa; revoca PlaENC desde las aplicaciones conectadas del broker e inténtalo de nuevo.` }
    } catch {
      return { ok: false, error: `No pudimos preparar la desconexión segura de ${providerConnection.broker_name}. Tu cuenta sigue activa; contacta soporte privado.` }
    }
  }
  const [{ error: vaultError }, { error: movementError }, { error: snapshotsError }] = await Promise.all([
    service.from('portfolio_provider_connections').delete().eq('user_id', user.id),
    service.from('portfolio_provider_movements').delete().eq('user_id', user.id),
    service.from('portfolio_snapshots').delete().eq('user_id', user.id),
  ])
  if (vaultError || movementError || snapshotsError) return { ok: false, error: 'Los brokers quedaron revocados, pero no pudimos retirar todos sus datos importados. Inténtalo más tarde desde soporte.' }

  const { data: whatsappConnection, error: whatsappLookupError } = await service
    .from('whatsapp_connections')
    .select('sender_hash')
    .eq('user_id', user.id)
    .maybeSingle()
  if (whatsappLookupError) return { ok: false, error: 'No pudimos preparar la eliminación de la conexión de WhatsApp. Tu cuenta sigue activa; inténtalo más tarde.' }
  const whatsappCleanup = await Promise.all([
    service.from('whatsapp_connections').delete().eq('user_id', user.id),
    service.from('whatsapp_link_challenges').delete().eq('user_id', user.id),
    service.from('whatsapp_conversations').delete().eq('user_id', user.id),
    service.from('whatsapp_webhook_events').delete().eq('user_id', user.id),
    whatsappConnection
      ? service.from('whatsapp_link_attempts').delete().eq('sender_hash', whatsappConnection.sender_hash)
      : Promise.resolve({ error: null }),
  ])
  if (whatsappCleanup.some(({ error }) => error)) return { ok: false, error: 'No pudimos retirar todos los datos de WhatsApp. Tu cuenta sigue activa; inténtalo más tarde.' }

  const { data: telegramConnection, error: telegramLookupError } = await service
    .from('telegram_connections')
    .select('chat_hash')
    .eq('user_id', user.id)
    .maybeSingle()
  if (telegramLookupError) return { ok: false, error: 'No pudimos preparar la eliminación de la conexión de Telegram. Tu cuenta sigue activa; inténtalo más tarde.' }
  const telegramCleanup = await Promise.all([
    service.from('telegram_connections').delete().eq('user_id', user.id),
    service.from('telegram_link_challenges').delete().eq('user_id', user.id),
    service.from('telegram_conversations').delete().eq('user_id', user.id),
    service.from('telegram_webhook_events').delete().eq('user_id', user.id),
    telegramConnection
      ? service.from('telegram_link_attempts').delete().eq('chat_hash', telegramConnection.chat_hash)
      : Promise.resolve({ error: null }),
  ])
  if (telegramCleanup.some(({ error }) => error)) return { ok: false, error: 'No pudimos retirar todos los datos de Telegram. Tu cuenta sigue activa; inténtalo más tarde.' }

  const { error: preparationError } = await service.rpc('prepare_account_deletion', { p_user_id: user.id })
  if (preparationError) {
    if (googleToken) await service.from('gmail_connections').delete().eq('user_id', user.id)
    return { ok: false, error: 'No pudimos completar la eliminación. Tu cuenta sigue activa; las conexiones externas ya fueron revocadas. Contacta soporte privado.' }
  }

  const { error: deletionError } = await service.auth.admin.deleteUser(user.id, false)
  if (deletionError) {
    return { ok: true, accountClosed: false }
  }

  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
  return { ok: true, accountClosed: true }
}
