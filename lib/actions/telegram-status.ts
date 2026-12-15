'use server'

import { createClient } from '@/lib/supabase/server'
import { getTelegramConfiguration } from '@/lib/telegram/security'

export type TelegramStatus = {
  configured: boolean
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
      captureEnabled: false,
      linkedAt: null,
      consentVersion: null,
    }
  }

  const config = getTelegramConfiguration()
  const configured = Boolean(config)
  const captureEnabled = Boolean(config?.expenseCaptureEnabled)

  const { data: connection } = await session
    .from('telegram_connections')
    .select('linked_at, consent_version')
    .eq('user_id', user.id)
    .maybeSingle()

  return {
    configured,
    captureEnabled,
    linkedAt: connection?.linked_at ?? null,
    consentVersion: connection?.consent_version ?? null,
  }
}
