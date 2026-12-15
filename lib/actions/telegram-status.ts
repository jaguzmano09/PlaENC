'use server'

import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { getTelegramConfiguration } from '@/lib/telegram/security'

export type TelegramStatus = {
  configured: boolean
  linkingEnabled: boolean
  captureEnabled: boolean
  linkedAt: string | null
  consentVersion: string | null
}

export async function getTelegramStatus(): Promise<TelegramStatus> {
  const session = await createClient()
  const { data: { user } } = await session.auth.getUser()
  if (!user) {
    return {
      configured: Boolean(getTelegramConfiguration()),
      linkingEnabled: false,
      captureEnabled: false,
      linkedAt: null,
      consentVersion: null,
    }
  }

  const config = getTelegramConfiguration()
  const configured = Boolean(config)
  const linkingEnabled = Boolean(config?.linkingEnabled)
  const captureEnabled = Boolean(config?.expenseCaptureEnabled)

  // telegram_connections has RLS with no policies and is granted to service_role only.
  // Read through the service client but always constrain by the authenticated user id.
  const { data: connection } = await createServiceRoleClient()
    .from('telegram_connections')
    .select('linked_at, consent_version')
    .eq('user_id', user.id)
    .maybeSingle()

  return {
    configured,
    linkingEnabled,
    captureEnabled,
    linkedAt: connection?.linked_at ?? null,
    consentVersion: connection?.consent_version ?? null,
  }
}
