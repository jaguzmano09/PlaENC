import { createServiceRoleClient } from '@/lib/supabase/server'
import { getWhatsAppLinkConfiguration, isValidMetaSignature, keyedDigest, constantTimeTextEqual } from '@/lib/whatsapp/security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_WEBHOOK_BYTES = 256 * 1024

type WebhookMessage = {
  id?: unknown
  from?: unknown
  type?: unknown
  text?: { body?: unknown }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function finishMessage(messageId: string, userId?: string) {
  const service = createServiceRoleClient()
  let query = service.from('whatsapp_webhook_events').update({ processed_at: new Date().toISOString() }).eq('provider_message_id', messageId)
  if (userId) query = query.eq('user_id', userId)
  return query
}

export async function GET(request: Request) {
  const configuration = getWhatsAppLinkConfiguration()
  if (!configuration) return new Response('Webhook unavailable', { status: 503 })

  const url = new URL(request.url)
  const mode = url.searchParams.get('hub.mode') ?? ''
  const token = url.searchParams.get('hub.verify_token') ?? ''
  const challenge = url.searchParams.get('hub.challenge') ?? ''
  if (mode !== 'subscribe' || !challenge || !constantTimeTextEqual(configuration.verifyToken, token)) {
    return new Response('Verification failed', { status: 403 })
  }
  return new Response(challenge, { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } })
}

export async function POST(request: Request) {
  const configuration = getWhatsAppLinkConfiguration()
  if (!configuration) return Response.json({ error: 'webhook_unavailable' }, { status: 503 })

  const declaredLength = Number(request.headers.get('content-length') ?? 0)
  if (declaredLength > MAX_WEBHOOK_BYTES) return Response.json({ error: 'payload_too_large' }, { status: 413 })

  const rawBody = Buffer.from(await request.arrayBuffer())
  if (rawBody.byteLength > MAX_WEBHOOK_BYTES) return Response.json({ error: 'payload_too_large' }, { status: 413 })
  if (!isValidMetaSignature(rawBody, request.headers.get('x-hub-signature-256'), configuration.appSecret)) {
    return Response.json({ error: 'invalid_signature' }, { status: 401 })
  }

  let payload: unknown
  try {
    payload = JSON.parse(rawBody.toString('utf8'))
  } catch {
    return Response.json({ error: 'invalid_payload' }, { status: 400 })
  }
  if (!isRecord(payload) || !Array.isArray(payload.entry)) return Response.json({ error: 'invalid_payload' }, { status: 400 })

  const service = createServiceRoleClient()
  const now = new Date()
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60_000).toISOString()
  const { error: expiredEventsError } = await service
    .from('whatsapp_webhook_events')
    .delete()
    .lte('expires_at', now.toISOString())
  if (expiredEventsError) return Response.json({ error: 'event_unavailable' }, { status: 503 })
  const { error: expiredAttemptsError } = await service
    .from('whatsapp_link_attempts')
    .delete()
    .lte('expires_at', now.toISOString())
  if (expiredAttemptsError) return Response.json({ error: 'event_unavailable' }, { status: 503 })

  for (const entry of payload.entry) {
    if (!isRecord(entry) || !Array.isArray(entry.changes)) continue
    for (const change of entry.changes) {
      if (!isRecord(change) || !isRecord(change.value) || !isRecord(change.value.metadata)
        || change.value.metadata.phone_number_id !== configuration.phoneNumberId
        || !Array.isArray(change.value.messages)) continue

      for (const rawMessage of change.value.messages) {
        if (!isRecord(rawMessage)) continue
        const message = rawMessage as WebhookMessage
        const messageId = typeof message.id === 'string' ? message.id : ''
        const waId = typeof message.from === 'string' ? message.from : ''
        if (!/^[\x21-\x7E]{1,200}$/.test(messageId) || !/^\d{5,20}$/.test(waId)) continue

        const { error: insertError } = await service.from('whatsapp_webhook_events').insert({
          provider_message_id: messageId,
          expires_at: expiresAt,
        })
        if (insertError?.code === '23505') {
          const { data: previous, error: previousError } = await service
            .from('whatsapp_webhook_events')
            .select('processed_at')
            .eq('provider_message_id', messageId)
            .maybeSingle()
          if (previousError) return Response.json({ error: 'event_unavailable' }, { status: 503 })
          if (previous?.processed_at) continue
        } else if (insertError) {
          return Response.json({ error: 'event_unavailable' }, { status: 503 })
        }

        const body = message.type === 'text' && isRecord(message.text) && typeof message.text.body === 'string'
          ? message.text.body.trim()
          : ''
        const linkMatch = /^VINCULAR\s+(\d{8})$/i.exec(body)
        if (!linkMatch) {
          const { error } = await finishMessage(messageId)
          if (error) return Response.json({ error: 'event_unavailable' }, { status: 503 })
          continue
        }

        const senderHash = keyedDigest(configuration.senderHashSecret, waId)
        const { data: attemptRows, error: attemptError } = await service.rpc('record_whatsapp_link_attempt', {
          p_sender_hash: senderHash,
        })
        if (attemptError) return Response.json({ error: 'link_unavailable' }, { status: 503 })
        if (!attemptRows?.[0]?.allowed) {
          const { error } = await finishMessage(messageId)
          if (error) return Response.json({ error: 'event_unavailable' }, { status: 503 })
          continue
        }

        const { error: linkError } = await service.rpc('consume_whatsapp_link_challenge', {
          p_code_hash: keyedDigest(configuration.linkSecret, linkMatch[1]),
          p_sender_hash: senderHash,
          p_provider_message_id: messageId,
        })
        if (linkError) return Response.json({ error: 'link_unavailable' }, { status: 503 })
        const { error: finishError } = await finishMessage(messageId)
        if (finishError) return Response.json({ error: 'event_unavailable' }, { status: 503 })
      }
    }
  }

  return Response.json({ received: true }, { status: 200, headers: { 'cache-control': 'no-store' } })
}
