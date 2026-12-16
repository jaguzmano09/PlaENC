'use server'

import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { getTelegramConfiguration, telegramPublicUrl } from '@/lib/telegram/security'

export type TelegramStatus = {
  configured: boolean
  linkingEnabled: boolean
  captureEnabled: boolean
  linkedAt: string | null
  consentVersion: string | null
  botUsername: string | null
  loginUrl: string | null
}

export async function getTelegramStatus(): Promise<TelegramStatus> {
  const config = getTelegramConfiguration()
  const session = await createClient()
  const { data: { user } } = await session.auth.getUser()
  const base: TelegramStatus = {
    configured: Boolean(config),
    linkingEnabled: Boolean(config?.linkingEnabled),
    captureEnabled: Boolean(config?.expenseCaptureEnabled),
    linkedAt: null,
    consentVersion: null,
    botUsername: config?.botUsername ?? null,
    loginUrl: telegramPublicUrl('/api/telegram/login')?.toString() ?? null,
  }
  if (!user) return base

  // telegram_connections has RLS with no policies and is granted to service_role only.
  // Read through the service client but always constrain by the authenticated user id.
  const { data: connection } = await createServiceRoleClient()
    .from('telegram_connections')
    .select('linked_at, consent_version')
    .eq('user_id', user.id)
    .maybeSingle()

  return {
    ...base,
    linkedAt: connection?.linked_at ?? null,
    consentVersion: connection?.consent_version ?? null,
  }
}
