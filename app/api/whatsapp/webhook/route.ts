import { randomUUID } from 'node:crypto'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { loadSuggestionsForOwner } from '@/lib/categorization/load'
import { suggestDestination } from '@/lib/categorization/destination-suggestions'
import { advanceExpenseCapture, startExpenseCapture, type ExpenseCaptureAction, type ExpenseCaptureState } from '@/lib/whatsapp/expense-conversation'
import { loadWhatsAppExpenseContext, bogotaToday } from '@/lib/whatsapp/expense-context'
import { reserveWhatsAppReply, sendWhatsAppReply, type WhatsAppReplyReservation } from '@/lib/whatsapp/outbound'
import { getWhatsAppExpenseConfiguration, getWhatsAppLinkConfiguration, isValidMetaSignature, keyedDigest, constantTimeTextEqual, type WhatsAppExpenseConfiguration } from '@/lib/whatsapp/security'
import { WHATSAPP_CONSENT_VERSION } from '@/lib/whatsapp/constants'
import type { Json } from '@/lib/types/database.types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_WEBHOOK_BYTES = 256 * 1024
const CONVERSATION_TTL_MS = 30 * 60 * 1000
const MAX_OPTION_LINES = 35

type WebhookMessage = { id?: unknown; from?: unknown; type?: unknown; text?: { body?: unknown } }
type StoredConversation = { version: 1; state: ExpenseCaptureState; option_ids: string[]; submission_id: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

function decodeConversation(value: unknown): StoredConversation | null {
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.state)
    || !Array.isArray(value.option_ids) || !value.option_ids.every((item) => typeof item === 'string')
    || !isUuid(value.submission_id)) return null
  const state = value.state
  const stages = ['awaiting_amount', 'awaiting_description', 'awaiting_destination', 'awaiting_account', 'awaiting_wallet', 'suggested_destination', 'awaiting_confirmation', 'blocked']
  if (typeof state.stage !== 'string' || !stages.includes(state.stage) || typeof state.occurred_at !== 'string') return null
  if ('description' in state && typeof state.description !== 'string') return null
  if ('amount' in state && (typeof state.amount !== 'number' || !Number.isSafeInteger(state.amount) || state.amount <= 0)) return null
  if (state.stage === 'awaiting_confirmation' && (!isUuid(state.account_id) || !isUuid(state.category_id)
    || (state.wallet_id !== null && !isUuid(state.wallet_id)))) return null
  if (state.stage === 'awaiting_wallet' && !isUuid(state.account_id)) return null
  return value as unknown as StoredConversation
}

function finishMessage(messageId: string, userId?: string) {
  const service = createServiceRoleClient()
  let query = service.from('whatsapp_webhook_events').update({ processed_at: new Date().toISOString(), claimed_at: null }).eq('provider_message_id', messageId)
  if (userId) query = query.eq('user_id', userId)
  return query
}

async function claimMessage(messageId: string) {
  const service = createServiceRoleClient()
  const { data, error } = await service.rpc('claim_whatsapp_webhook_event', { p_provider_message_id: messageId })
  return { claimed: data === true, error }
}

async function releaseMessage(messageId: string) {
  const service = createServiceRoleClient()
  await service.from('whatsapp_webhook_events').update({ claimed_at: null })
    .eq('provider_message_id', messageId).is('processed_at', null)
}

async function markMessageOwner(messageId: string, userId: string) {
  const service = createServiceRoleClient()
  const { error } = await service.from('whatsapp_webhook_events').update({ user_id: userId })
    .eq('provider_message_id', messageId).is('processed_at', null)
  return !error
}

function formatReply(text: string, options: { id: string; label: string }[]) {
  const lines = options.slice(0, MAX_OPTION_LINES).map((option, index) => `${index + 1}. ${option.label}`)
  const more = options.length > MAX_OPTION_LINES ? '\nSi no aparece el destino, continúa desde PlaENC.' : ''
  return `${text}${lines.length ? `\n\n${lines.join('\n')}${more}` : ''}`.slice(0, 3900)
}

function directAction(state: ExpenseCaptureState, text: string, optionIds: string[]): ExpenseCaptureAction {
  const normalized = text.trim().toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  if (normalized === 'cancelar' || normalized === 'cancel' || normalized === 'salir') return { type: 'cancel' }
  const number = /^(\d{1,2})$/.exec(normalized)
  if (number) {
    const option = optionIds[Number(number[1]) - 1]
    if (option === 'confirm') return { type: 'confirm' }
    if (option === 'cancel') return { type: 'cancel' }
    if (option === 'change_destination') return { type: 'change_destination' }
    if (option === 'use_suggestion') return { type: 'use_suggestion' }
    if (option?.startsWith('account:')) return { type: 'select_account', account_id: option.slice('account:'.length) }
    if (option?.startsWith('wallet:')) return { type: 'select_wallet', wallet_id: option.slice('wallet:'.length) }
  }
  if (state.stage === 'suggested_destination') {
    if (['si', 'usar', 'usar destino'].includes(normalized)) return { type: 'use_suggestion' }
    if (['no', 'cambiar', 'elegir otra cuenta'].includes(normalized)) return { type: 'change_destination' }
  }
  if (state.stage === 'awaiting_confirmation') {
    if (['si', 'confirmar', 'confirmo', 'registrar'].includes(normalized)) return { type: 'confirm' }
    if (['cambiar', 'cambiar destino'].includes(normalized)) return { type: 'change_destination' }
    if (normalized === 'no') return { type: 'cancel' }
  }
  return { type: 'text', text }
}

async function findSuggestion(service: ReturnType<typeof createServiceRoleClient>, userId: string, description: string) {
  const loaded = await loadSuggestionsForOwner(service, userId)
  if (loaded.unavailable) return undefined
  const suggestion = suggestDestination(description, 'Gasto', loaded.patterns)
  return suggestion ? `${suggestion.accountId}:${suggestion.walletId ?? ''}` : undefined
}

async function deliverReply(
  config: WhatsAppExpenseConfiguration,
  recipient: string,
  message: string,
  reservation: WhatsAppReplyReservation,
) {
  await sendWhatsAppReply(config, recipient, message, reservation)
}

function hasExpenseIntent(text: string) {
  return /^(?:gast[eé]|pagu[eé]|compr[eé]|consum[ií])\b/i.test(text.trim()) || /^\$?\s*\d/.test(text.trim())
}

async function processExpenseMessage(
  service: ReturnType<typeof createServiceRoleClient>,
  config: WhatsAppExpenseConfiguration,
  userId: string,
  senderHash: string,
  messageId: string,
  recipient: string,
  body: string,
) {
  const context = await loadWhatsAppExpenseContext(service, userId)
  if (!context) {
    const reservation = await reserveWhatsAppReply(service, config)
    if (reservation.allowed) await deliverReply(config, recipient, 'No pude comprobar tus cuentas ahora. No registré nada; inténtalo de nuevo en un momento.', reservation)
    return
  }

  const { data: storedRow, error: storedError } = await service.from('whatsapp_conversations')
    .select('state').eq('user_id', userId).gt('expires_at', new Date().toISOString()).maybeSingle()
  if (storedError) {
    const reservation = await reserveWhatsAppReply(service, config)
    if (reservation.allowed) await deliverReply(config, recipient, 'No pude abrir la conversación de forma segura. No registré nada; inténtalo de nuevo.', reservation)
    return
  }
  const stored = storedRow ? decodeConversation(storedRow.state) : null
  if (storedRow && !stored) await service.from('whatsapp_conversations').delete().eq('user_id', userId)

  const replaceDraft = Boolean(stored && hasExpenseIntent(body) && /^(?:gast[eé]|pagu[eé]|compr[eé]|consum[ií])\b/i.test(body.trim()))
  const suggestionDescription = replaceDraft
      ? undefined
      : stored?.state.stage === 'awaiting_amount'
        ? stored.state.description
        : stored?.state.stage === 'awaiting_description'
          ? body.trim()
          : undefined
  const parsedForSuggestion = (!stored || replaceDraft) && hasExpenseIntent(body) ? body : ''
  let suggestedKey: string | undefined
  if (suggestionDescription) suggestedKey = await findSuggestion(service, userId, suggestionDescription)
  else if (parsedForSuggestion) {
    const parsed = startExpenseCapture(parsedForSuggestion, bogotaToday(), [], [])
    if (parsed.state && 'description' in parsed.state && parsed.state.description) {
      suggestedKey = await findSuggestion(service, userId, parsed.state.description)
    }
  }

  let reply: ReturnType<typeof startExpenseCapture>
  let submissionId = stored?.submission_id ?? randomUUID()
  let interruptionNotice = ''
  if (!stored || replaceDraft) {
    if (!hasExpenseIntent(body)) {
      reply = { state: null, text: 'Para registrar un gasto, escribe por ejemplo: «Gasté 1800 en almuerzo». No registré nada.' }
    } else {
      if (stored && replaceDraft) interruptionNotice = 'Dejé sin efecto el borrador anterior.\n\n'
      submissionId = randomUUID()
      reply = startExpenseCapture(body, bogotaToday(), context.accounts, context.destinations, suggestedKey)
    }
  } else {
    const state = stored.state
    const action = directAction(state, body, stored.option_ids)
    reply = advanceExpenseCapture(state, action, context.accounts, context.destinations, suggestedKey)
  }

  const reservation = await reserveWhatsAppReply(service, config)
  if (!reservation.allowed) return

  if (reply.confirmation) {
    const { data, error } = await service.rpc('confirm_whatsapp_expense', {
      p_user_id: userId,
      p_sender_hash: senderHash,
      p_provider_message_id: messageId,
      p_submission_id: submissionId,
      p_occurred_at: reply.confirmation.occurred_at,
      p_amount: reply.confirmation.amount,
      p_description: reply.confirmation.description,
      p_account_id: reply.confirmation.account_id,
      p_wallet_id: reply.confirmation.wallet_id,
      p_category_id: reply.confirmation.category_id,
    })
    if (error || !data?.[0]?.transaction_id) {
      await service.from('whatsapp_conversations').delete().eq('user_id', userId)
      await deliverReply(config, recipient, 'No pude confirmar el gasto porque el destino o su presupuesto cambió. No se guardó; revisa la cuenta en PlaENC y vuelve a intentarlo.', reservation)
      return
    }
    const summary = `Gasto registrado en PlaENC ✓\n${reply.confirmation.description} · $${reply.confirmation.amount.toLocaleString('es-CO')} COP\nFecha: ${reply.confirmation.occurred_at}`
    await deliverReply(config, recipient, summary, reservation)
    return
  }

  const visibleOptions = (reply.options ?? []).slice(0, MAX_OPTION_LINES)
  const optionIds = visibleOptions.map((option) => option.id)
  if (reply.state) {
    const next: StoredConversation = { version: 1, state: reply.state, option_ids: optionIds, submission_id: submissionId }
    const { error } = await service.from('whatsapp_conversations').upsert({
      user_id: userId,
      state: next as unknown as Json,
      updated_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + CONVERSATION_TTL_MS).toISOString(),
    })
    if (error) {
      await deliverReply(config, recipient, 'No pude guardar el borrador de forma segura. No registré nada; inténtalo de nuevo.', reservation)
      return
    }
  } else {
    await service.from('whatsapp_conversations').delete().eq('user_id', userId)
  }
  await deliverReply(config, recipient, `${interruptionNotice}${formatReply(reply.text, visibleOptions)}`, reservation)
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
  try { payload = JSON.parse(rawBody.toString('utf8')) } catch { return Response.json({ error: 'invalid_payload' }, { status: 400 }) }
  if (!isRecord(payload) || !Array.isArray(payload.entry)) return Response.json({ error: 'invalid_payload' }, { status: 400 })

  const service = createServiceRoleClient()
  const now = new Date()
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60_000).toISOString()
  const { error: expiredEventsError } = await service.from('whatsapp_webhook_events').delete().lte('expires_at', now.toISOString())
  if (expiredEventsError) return Response.json({ error: 'event_unavailable' }, { status: 503 })
  const { error: expiredAttemptsError } = await service.from('whatsapp_link_attempts').delete().lte('expires_at', now.toISOString())
  if (expiredAttemptsError) return Response.json({ error: 'event_unavailable' }, { status: 503 })
  const { error: expiredConversationsError } = await service.from('whatsapp_conversations').delete().lte('expires_at', now.toISOString())
  if (expiredConversationsError) return Response.json({ error: 'event_unavailable' }, { status: 503 })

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

        const { error: insertError } = await service.from('whatsapp_webhook_events').insert({ provider_message_id: messageId, expires_at: expiresAt })
        if (insertError?.code === '23505') {
          const { data: previous, error: previousError } = await service.from('whatsapp_webhook_events')
            .select('processed_at').eq('provider_message_id', messageId).maybeSingle()
          if (previousError) return Response.json({ error: 'event_unavailable' }, { status: 503 })
          if (previous?.processed_at) continue
        } else if (insertError) return Response.json({ error: 'event_unavailable' }, { status: 503 })

        const { claimed, error: claimError } = await claimMessage(messageId)
        if (claimError) return Response.json({ error: 'event_unavailable' }, { status: 503 })
        if (!claimed) continue

        const body = message.type === 'text' && isRecord(message.text) && typeof message.text.body === 'string'
          ? message.text.body.trim().slice(0, 2000)
          : ''
        const linkMatch = /^VINCULAR\s+(\d{8})$/i.exec(body)
        if (linkMatch) {
          const senderHash = keyedDigest(configuration.senderHashSecret, waId)
          const { data: attemptRows, error: attemptError } = await service.rpc('record_whatsapp_link_attempt', { p_sender_hash: senderHash })
          if (attemptError) { await releaseMessage(messageId); return Response.json({ error: 'link_unavailable' }, { status: 503 }) }
          if (attemptRows?.[0]?.allowed) {
            const { error: linkError } = await service.rpc('consume_whatsapp_link_challenge', {
              p_code_hash: keyedDigest(configuration.linkSecret, linkMatch[1]),
              p_sender_hash: senderHash,
              p_provider_message_id: messageId,
            })
            if (linkError) { await releaseMessage(messageId); return Response.json({ error: 'link_unavailable' }, { status: 503 }) }
          }
          const { error } = await finishMessage(messageId)
          if (error) return Response.json({ error: 'event_unavailable' }, { status: 503 })
          continue
        }

        const expenseConfig = getWhatsAppExpenseConfiguration()
        if (!expenseConfig || !body) {
          const { error } = await finishMessage(messageId)
          if (error) return Response.json({ error: 'event_unavailable' }, { status: 503 })
          continue
        }

        const senderHash = keyedDigest(configuration.senderHashSecret, waId)
        const { data: connection, error: connectionError } = await service.from('whatsapp_connections')
          .select('user_id, consent_version, consented_at').eq('sender_hash', senderHash).maybeSingle()
        if (connectionError) { await releaseMessage(messageId); return Response.json({ error: 'event_unavailable' }, { status: 503 }) }
        if (!connection?.user_id) {
          const { error } = await finishMessage(messageId)
          if (error) return Response.json({ error: 'event_unavailable' }, { status: 503 })
          continue
        }
        if (!await markMessageOwner(messageId, connection.user_id)) {
          await releaseMessage(messageId)
          return Response.json({ error: 'event_unavailable' }, { status: 503 })
        }

        if (connection.consent_version !== WHATSAPP_CONSENT_VERSION || !connection.consented_at) {
          const { error } = await finishMessage(messageId, connection.user_id)
          if (error) return Response.json({ error: 'event_unavailable' }, { status: 503 })
          continue
        }

        try {
          await processExpenseMessage(service, expenseConfig, connection.user_id, senderHash, messageId, waId, body)
        } catch {
          await releaseMessage(messageId)
          return Response.json({ error: 'message_unavailable' }, { status: 503 })
        }
        const { error } = await finishMessage(messageId, connection.user_id)
        if (error) return Response.json({ error: 'event_unavailable' }, { status: 503 })
      }
    }
  }

  return Response.json({ received: true }, { status: 200, headers: { 'cache-control': 'no-store' } })
}
