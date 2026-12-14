import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/types/database.types'
import type { WhatsAppExpenseConfiguration } from './security'
import { bogotaMonthStart } from './expense-context'

type ServiceClient = SupabaseClient<Database>
export type WhatsAppReplyReservation = { allowed: boolean; messagesSent: number; warningDue: boolean }

export async function reserveWhatsAppReply(db: ServiceClient, configuration: WhatsAppExpenseConfiguration): Promise<WhatsAppReplyReservation> {
  const { data, error } = await db.rpc('reserve_whatsapp_outbound_message', {
    p_phone_number_id: configuration.phoneNumberId,
    p_month_start: bogotaMonthStart(),
  })
  const reservation = data?.[0]
  if (error || !reservation) return { allowed: false, messagesSent: 950, warningDue: false }
  return {
    allowed: reservation.allowed,
    messagesSent: reservation.messages_sent,
    warningDue: reservation.warning_due,
  }
}

export async function sendWhatsAppReply(
  configuration: WhatsAppExpenseConfiguration,
  recipient: string,
  message: string,
  reservation: WhatsAppReplyReservation,
) {
  if (!reservation.allowed || !/^\d{5,20}$/.test(recipient)) return false
  const suffix = reservation.messagesSent >= 950
    ? '\n\nAlcanzaste el límite mensual de mensajes de PlaENC. El registro por WhatsApp queda pausado hasta el próximo mes; puedes continuar en plaenc.vercel.app.'
    : reservation.warningDue
      ? '\n\nAviso: quedan 50 mensajes de WhatsApp este mes. Al llegar al límite, podrás continuar desde PlaENC.'
      : ''
  try {
    const response = await fetch(`https://graph.facebook.com/${configuration.graphApiVersion}/${configuration.phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${configuration.accessToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipient,
        type: 'text',
        text: { preview_url: false, body: `${message}${suffix}`.slice(0, 4096) },
      }),
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    })
    return response.ok
  } catch {
    // Message contents and provider credentials must never be logged.
    return false
  }
}
