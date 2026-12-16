import { randomUUID } from 'node:crypto'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { loadSuggestionsForOwner } from '@/lib/categorization/load'
import { suggestDestination } from '@/lib/categorization/destination-suggestions'
import { advanceExpenseCapture, directAction, hasExpenseIntent, replyOptionIds, startExpenseCapture, startsExpense, type ExpenseCaptureState } from '@/lib/expense-capture/conversation'
import { parseExpenseMessage } from '@/lib/expense-capture/expense-message'
import { bogotaToday, loadExpenseCaptureContext } from '@/lib/expense-capture/context'
import { keyedDigest, getTelegramConfiguration, constantTimeTextEqual } from '@/lib/telegram/security'
import { decryptTelegramReply, encryptTelegramReply } from '@/lib/telegram/reply-cache'
import { telegramWelcomeMessage } from '@/lib/telegram/messages'
import { TELEGRAM_CONSENT_VERSION } from '@/lib/telegram/constants'
import type { Json } from '@/lib/types/database.types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_WEBHOOK_BYTES = 96 * 1024
const CONVERSATION_TTL_MS = 30 * 60 * 1000
const MAX_OPTION_LINES = 30
const MAX_TELEGRAM_TEXT = 2800
const WEBHOOK_EVENT_TTL_MS = 7 * 24 * 60 * 60 * 1000
const CONFIRMED_EXPENSE_REPLY = 'Gasto registrado en PlaENC. Puedes consultar el movimiento en la plataforma.'

type TelegramMessage = { chat?: { id?: unknown; type?: unknown }; from?: { id?: unknown }; text?: unknown }
type StoredConversation = { version: 1; capture: ExpenseCaptureState; option_ids: string[]; submission_id: string }

function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function isUuid(value: unknown): value is string { return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) }
function isTelegramId(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value !== 0 }

function decodeConversation(value: unknown): StoredConversation | null {
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.capture) || !Array.isArray(value.option_ids)
    || !value.option_ids.every((item) => typeof item === 'string') || !isUuid(value.submission_id)) return null
  const state = value.capture
  const stages = ['awaiting_details_confirmation', 'awaiting_correction', 'awaiting_amount', 'awaiting_description', 'awaiting_destination', 'awaiting_account', 'awaiting_wallet', 'suggested_destination', 'awaiting_confirmation', 'blocked']
  if (typeof state.stage !== 'string' || !stages.includes(state.stage) || typeof state.occurred_at !== 'string') return null
  if ('description' in state && typeof state.description !== 'string') return null
  if ('amount' in state && (typeof state.amount !== 'number' || !Number.isSafeInteger(state.amount) || state.amount <= 0)) return null
  if (state.stage === 'awaiting_confirmation' && (!isUuid(state.account_id) || !isUuid(state.category_id) || (state.wallet_id !== null && !isUuid(state.wallet_id)))) return null
  if (state.stage === 'awaiting_wallet' && !isUuid(state.account_id)) return null
  return value as unknown as StoredConversation
}

async function sendTelegramMessage(config: NonNullable<ReturnType<typeof getTelegramConfiguration>>, chatId: number, text: string) {
  try {
    const response = await fetch(`https://api.telegram.org/bot${config.botToken}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: text.slice(0, MAX_TELEGRAM_TEXT), link_preview_options: { is_disabled: true } }),
      signal: AbortSignal.timeout(8000), cache: 'no-store',
    })
    return response.ok
  } catch { return false }
}

async function findSuggestion(service: ReturnType<typeof createServiceRoleClient>, userId: string, description: string) {
  const loaded = await loadSuggestionsForOwner(service, userId)
  if (loaded.unavailable) return undefined
  const suggestion = suggestDestination(description, 'Gasto', loaded.patterns)
  return suggestion ? `${suggestion.accountId}:${suggestion.walletId ?? ''}` : undefined
}

function formatReply(text: string, options: { id: string; label: string }[]) {
  const visible = options.slice(0, MAX_OPTION_LINES).map((option, index) => `${index + 1}. ${option.label}`)
  const more = options.length > MAX_OPTION_LINES ? '\nSi no aparece el destino, continúa desde PlaENC.' : ''
  return `${text}${visible.length ? `\n\n${visible.join('\n')}${more}` : ''}`
}

async function finishEvent(service: ReturnType<typeof createServiceRoleClient>, updateId: number, userId: string | null) {
  let query = service.from('telegram_webhook_events').update({ processed_at: new Date().toISOString(), claimed_at: null }).eq('update_id', String(updateId))
  if (userId === null) query = query.is('user_id', null)
  else query = query.eq('user_id', userId)
  return query
}

async function releaseEvent(service: ReturnType<typeof createServiceRoleClient>, updateId: number) {
  await service.from('telegram_webhook_events').update({ claimed_at: null }).eq('update_id', String(updateId)).is('processed_at', null)
}

async function processExpenseMessage(
  service: ReturnType<typeof createServiceRoleClient>,
  config: NonNullable<ReturnType<typeof getTelegramConfiguration>>,
  userId: string,
  chatHash: string,
  updateId: number,
  body: string,
) {
  const context = await loadExpenseCaptureContext(service, userId)
  if (!context) throw new Error('Telegram expense context unavailable')
  const { data: storedRow, error: storedError } = await service.from('telegram_conversations').select('state').eq('user_id', userId).gt('expires_at', new Date().toISOString()).maybeSingle()
  if (storedError) throw new Error('Telegram conversation unavailable')
  const stored = storedRow ? decodeConversation(storedRow.state) : null
  if (storedRow && !stored) await service.from('telegram_conversations').delete().eq('user_id', userId)
  const parsedBody = parseExpenseMessage(body)
  const inlineCorrectionStage = Boolean(stored && (stored.capture.stage === 'awaiting_details_confirmation' || stored.capture.stage === 'awaiting_correction'))
  const replaceDraft = Boolean(stored && (startsExpense(body) || (!inlineCorrectionStage && parsedBody.ok)))
  let suggestionDescription: string | undefined
  if (!replaceDraft && stored) {
    const capture = stored.capture
    if (capture.stage === 'awaiting_amount') suggestionDescription = capture.description
    else if (capture.stage === 'awaiting_description') suggestionDescription = body.trim()
    else if (capture.stage === 'awaiting_details_confirmation') {
      const action = directAction(capture, body, stored.option_ids)
      if (action.type === 'confirm_details') suggestionDescription = capture.description
      else if (action.type === 'text' && parsedBody.ok) suggestionDescription = parsedBody.description
    } else if (capture.stage === 'awaiting_correction' && parsedBody.ok) {
      suggestionDescription = parsedBody.description
    }
  } else if (hasExpenseIntent(body)) {
    if (parsedBody.ok || (parsedBody.reason === 'missing_amount' && parsedBody.description)) suggestionDescription = parsedBody.description || undefined
  }
  let suggestedKey: string | undefined
  if (suggestionDescription) suggestedKey = await findSuggestion(service, userId, suggestionDescription)

  let reply: ReturnType<typeof startExpenseCapture>
  const submissionId = !stored || replaceDraft ? randomUUID() : stored.submission_id
  let interruptionNotice = ''
  if (!stored || replaceDraft) {
    if (!hasExpenseIntent(body)) reply = { state: null, text: 'Para registrar un gasto, escribe por ejemplo: «Gasté 1800 en almuerzo». No registré nada.' }
    else {
      if (stored && replaceDraft) interruptionNotice = 'Dejé sin efecto el borrador anterior.\n\n'
      reply = startExpenseCapture(body, bogotaToday())
    }
  } else reply = advanceExpenseCapture(stored.capture, directAction(stored.capture, body, stored.option_ids), context.accounts, context.destinations, suggestedKey)

  if (reply.confirmation) {
    const replyEnvelope = encryptTelegramReply(config.linkSecret, CONFIRMED_EXPENSE_REPLY)
    const { data, error } = await service.rpc('confirm_telegram_expense', {
      p_user_id: userId, p_chat_hash: chatHash, p_update_id: String(updateId), p_submission_id: submissionId,
      p_occurred_at: reply.confirmation.occurred_at, p_amount: reply.confirmation.amount, p_description: reply.confirmation.description,
      p_account_id: reply.confirmation.account_id, p_wallet_id: reply.confirmation.wallet_id, p_category_id: reply.confirmation.category_id,
      p_reply_envelope: replyEnvelope,
    })
    if (error || !data?.[0]?.transaction_id) throw new Error('Telegram expense confirmation unavailable')
    return
  }

  const optionIds = replyOptionIds(reply, stored ? { state: stored.capture, option_ids: stored.option_ids } : null, MAX_OPTION_LINES)
  const next = reply.state ? { version: 1, capture: reply.state, option_ids: optionIds, submission_id: submissionId } satisfies StoredConversation : null
  const replyText = `${interruptionNotice}${formatReply(reply.text, reply.options ?? [])}`
  const { data: saved, error } = await service.rpc('save_telegram_webhook_reply', {
    p_update_id: String(updateId),
    p_user_id: userId,
    p_conversation_state: next as unknown as Json | null,
    p_conversation_expires_at: next ? new Date(Date.now() + CONVERSATION_TTL_MS).toISOString() : null,
    p_reply_envelope: encryptTelegramReply(config.linkSecret, replyText.slice(0, MAX_TELEGRAM_TEXT)),
  })
  if (error || !saved) throw new Error('Telegram reply could not be saved')
}

async function persistReply(
  service: ReturnType<typeof createServiceRoleClient>,
  config: NonNullable<ReturnType<typeof getTelegramConfiguration>>,
  updateId: number,
  userId: string | null,
  text: string,
) {
  const { data, error } = await service.rpc('save_telegram_webhook_reply', {
    p_update_id: String(updateId), p_user_id: userId, p_conversation_state: null,
    p_conversation_expires_at: null, p_reply_envelope: encryptTelegramReply(config.linkSecret, text.slice(0, MAX_TELEGRAM_TEXT)),
  })
  if (error || !data) throw new Error('Telegram webhook reply could not be saved')
}

async function deliverStoredReply(
  service: ReturnType<typeof createServiceRoleClient>,
  config: NonNullable<ReturnType<typeof getTelegramConfiguration>>,
  updateId: number,
  chatId: number,
  userId: string | null,
) {
  const { data: event, error } = await service.from('telegram_webhook_events').select('reply_envelope')
    .eq('update_id', String(updateId)).maybeSingle()
  if (error || !event?.reply_envelope) {
    await releaseEvent(service, updateId)
    return false
  }
  let text: string
  try { text = decryptTelegramReply(config.linkSecret, event.reply_envelope) }
  catch { await releaseEvent(service, updateId); return false }
  if (!await sendTelegramMessage(config, chatId, text)) {
    await releaseEvent(service, updateId)
    return false
  }
  const { error: finishError } = await finishEvent(service, updateId, userId)
  if (finishError) { await releaseEvent(service, updateId); return false }
  return true
}

async function respondToWebhook(
  service: ReturnType<typeof createServiceRoleClient>,
  config: NonNullable<ReturnType<typeof getTelegramConfiguration>>,
  updateId: number,
  chatId: number,
  userId: string | null,
  text: string,
) {
  try { await persistReply(service, config, updateId, userId, text) }
  catch { await releaseEvent(service, updateId); return false }
  return deliverStoredReply(service, config, updateId, chatId, userId)
}

export async function POST(request: Request) {
  const config = getTelegramConfiguration()
  if (!config) return Response.json({ error: 'webhook_unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  const suppliedSecret = request.headers.get('x-telegram-bot-api-secret-token') ?? ''
  if (!constantTimeTextEqual(config.webhookSecret, suppliedSecret)) return Response.json({ error: 'invalid_secret' }, { status: 401, headers: { 'cache-control': 'no-store' } })
  if (!config.linkingEnabled) return Response.json({ received: true }, { status: 200, headers: { 'cache-control': 'no-store' } })
  const declaredLength = Number(request.headers.get('content-length') ?? 0)
  if (declaredLength > MAX_WEBHOOK_BYTES) return Response.json({ error: 'payload_too_large' }, { status: 413 })
  const rawBody = Buffer.from(await request.arrayBuffer())
  if (rawBody.byteLength > MAX_WEBHOOK_BYTES) return Response.json({ error: 'payload_too_large' }, { status: 413 })
  let payload: unknown
  try { payload = JSON.parse(rawBody.toString('utf8')) } catch { return Response.json({ error: 'invalid_payload' }, { status: 400 }) }
  if (!isRecord(payload) || !Number.isSafeInteger(payload.update_id) || (payload.update_id as number) < 0 || !isRecord(payload.message)) return Response.json({ received: true }, { status: 200 })
  const updateId = payload.update_id as number
  const message = payload.message as TelegramMessage
  if (!isRecord(message.chat) || message.chat.type !== 'private' || !isTelegramId(message.chat.id)
    || !isRecord(message.from) || !isTelegramId(message.from.id) || message.chat.id !== message.from.id) return Response.json({ received: true }, { status: 200 })
  const chatId = message.chat.id
  const text = typeof message.text === 'string' ? message.text.trim().slice(0, 2000) : ''
  const service = createServiceRoleClient()
  const expiresAt = new Date(Date.now() + WEBHOOK_EVENT_TTL_MS).toISOString()
  const { error: insertError } = await service.from('telegram_webhook_events').insert({ update_id: String(updateId), expires_at: expiresAt })
  if (insertError?.code === '23505') {
    const { data: previous, error } = await service.from('telegram_webhook_events').select('processed_at').eq('update_id', String(updateId)).maybeSingle()
    if (error) return Response.json({ error: 'event_unavailable' }, { status: 503 })
    if (previous?.processed_at) return Response.json({ received: true }, { status: 200 })
  } else if (insertError) return Response.json({ error: 'event_unavailable' }, { status: 503 })
  const { data: claimed, error: claimError } = await service.rpc('claim_telegram_webhook_event', { p_update_id: String(updateId) })
  if (claimError) return Response.json({ error: 'event_unavailable' }, { status: 503 })
  if (!claimed) {
    const { data: state } = await service.from('telegram_webhook_events').select('processed_at').eq('update_id', String(updateId)).maybeSingle()
    return state?.processed_at
      ? Response.json({ received: true }, { status: 200 })
      : Response.json({ error: 'event_in_progress' }, { status: 503 })
  }

  const { data: claimedEvent, error: claimedEventError } = await service.from('telegram_webhook_events').select('reply_envelope,user_id').eq('update_id', String(updateId)).maybeSingle()
  if (claimedEventError || !claimedEvent) { await releaseEvent(service, updateId); return Response.json({ error: 'event_unavailable' }, { status: 503 }) }
  if (claimedEvent.reply_envelope) {
    const delivered = await deliverStoredReply(service, config, updateId, chatId, claimedEvent.user_id)
    return delivered ? Response.json({ received: true }, { status: 200, headers: { 'cache-control': 'no-store' } }) : Response.json({ error: 'reply_delivery_unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  }

  const chatHash = keyedDigest(config.chatHashSecret, String(chatId))
  const startMatch = /^\/start(?:@[A-Za-z0-9_]+)?(?:\s+([0-9]{8}))?$/i.exec(text)
  if (startMatch) {
    if (startMatch[1]) {
      const { data: attempts, error: attemptError } = await service.rpc('record_telegram_link_attempt', { p_chat_hash: chatHash })
      if (attemptError) { await releaseEvent(service, updateId); return Response.json({ error: 'link_unavailable' }, { status: 503 }) }
      let replyText: string
      let replyUserId: string | null = null
      if (attempts?.[0]?.allowed) {
        const { data: linked, error } = await service.rpc('consume_telegram_link_challenge', { p_code_hash: keyedDigest(config.linkSecret, startMatch[1]), p_chat_hash: chatHash, p_update_id: String(updateId) })
        if (error) { await releaseEvent(service, updateId); return Response.json({ error: 'link_unavailable' }, { status: 503 }) }
        if (linked === 'event_unavailable') { await releaseEvent(service, updateId); return Response.json({ error: 'event_unavailable' }, { status: 503 }) }
        if (linked === 'linked') {
          const { data: connection, error: connectionError } = await service.from('telegram_connections').select('user_id').eq('chat_hash', chatHash).maybeSingle()
          if (connectionError || !connection?.user_id) { await releaseEvent(service, updateId); return Response.json({ error: 'link_unavailable' }, { status: 503 }) }
          replyUserId = connection.user_id
          replyText = telegramWelcomeMessage(config.expenseCaptureEnabled)
        } else replyText = 'No pude vincular esta cuenta. El código puede haber vencido, ser incorrecto o ya estar usado. Vuelve a vincular desde el Centro de revisión en PlaENC.'
      } else replyText = 'Se alcanzó el límite temporal de intentos. Espera una hora y solicita otro enlace desde PlaENC.'
      const delivered = await respondToWebhook(service, config, updateId, chatId, replyUserId, replyText)
      return delivered ? Response.json({ received: true }, { status: 200, headers: { 'cache-control': 'no-store' } }) : Response.json({ error: 'reply_delivery_unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } })
    }
    const { data: existing, error: existingError } = await service.from('telegram_connections')
      .select('user_id, consent_version').eq('chat_hash', chatHash).maybeSingle()
    if (existingError) { await releaseEvent(service, updateId); return Response.json({ error: 'event_unavailable' }, { status: 503 }) }
    if (!existing?.user_id) {
      const delivered = await respondToWebhook(service, config, updateId, chatId, null, 'Hola. Para vincularme con tu cuenta, abre el Centro de revisión en PlaENC, entra a la pestaña Telegram y autoriza con el botón de Telegram.')
      return delivered ? Response.json({ received: true }, { status: 200, headers: { 'cache-control': 'no-store' } }) : Response.json({ error: 'reply_delivery_unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } })
    }
    const { error: ownerError } = await service.from('telegram_webhook_events')
      .update({ user_id: existing.user_id }).eq('update_id', String(updateId)).is('processed_at', null)
    if (ownerError) { await releaseEvent(service, updateId); return Response.json({ error: 'event_unavailable' }, { status: 503 }) }
    const linkedMessage = existing.consent_version !== TELEGRAM_CONSENT_VERSION
      ? 'Tu autorización de privacidad requiere renovación. Abre el Centro de revisión en PlaENC (pestaña Telegram) antes de continuar.'
      : telegramWelcomeMessage(config.expenseCaptureEnabled)
    const delivered = await respondToWebhook(service, config, updateId, chatId, existing.user_id, linkedMessage)
    return delivered ? Response.json({ received: true }, { status: 200, headers: { 'cache-control': 'no-store' } }) : Response.json({ error: 'reply_delivery_unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  }

  const { data: connection, error: connectionError } = await service.from('telegram_connections').select('user_id, consent_version').eq('chat_hash', chatHash).maybeSingle()
  if (connectionError) { await releaseEvent(service, updateId); return Response.json({ error: 'event_unavailable' }, { status: 503 }) }
  if (!connection?.user_id) {
    const delivered = await respondToWebhook(service, config, updateId, chatId, null, 'Primero vincula tu cuenta desde el Centro de revisión en PlaENC (pestaña Telegram). No procesé este mensaje.')
    return delivered ? Response.json({ received: true }, { status: 200, headers: { 'cache-control': 'no-store' } }) : Response.json({ error: 'reply_delivery_unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  }
  const { error: ownerError } = await service.from('telegram_webhook_events').update({ user_id: connection.user_id }).eq('update_id', String(updateId)).is('processed_at', null)
  if (ownerError) { await releaseEvent(service, updateId); return Response.json({ error: 'event_unavailable' }, { status: 503 }) }
  if (connection.consent_version !== TELEGRAM_CONSENT_VERSION) {
    const delivered = await respondToWebhook(service, config, updateId, chatId, connection.user_id, 'Tu autorización de privacidad requiere renovación. Abre el Centro de revisión en PlaENC (pestaña Telegram) antes de continuar.')
    return delivered ? Response.json({ received: true }, { status: 200, headers: { 'cache-control': 'no-store' } }) : Response.json({ error: 'reply_delivery_unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  }
  if (!config.expenseCaptureEnabled) {
    const delivered = await respondToWebhook(service, config, updateId, chatId, connection.user_id, 'El registro de gastos por Telegram aún está en preparación. No procesé ni guardé tu mensaje.')
    return delivered ? Response.json({ received: true }, { status: 200, headers: { 'cache-control': 'no-store' } }) : Response.json({ error: 'reply_delivery_unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  }
  if (!text) {
    const delivered = await respondToWebhook(service, config, updateId, chatId, connection.user_id, 'Por ahora solo puedo procesar texto. No registré ningún movimiento.')
    return delivered ? Response.json({ received: true }, { status: 200, headers: { 'cache-control': 'no-store' } }) : Response.json({ error: 'reply_delivery_unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  }
  try { await processExpenseMessage(service, config, connection.user_id, chatHash, updateId, text) }
  catch {
    await releaseEvent(service, updateId)
    return Response.json({ error: 'message_unavailable' }, { status: 503 })
  }
  const delivered = await deliverStoredReply(service, config, updateId, chatId, connection.user_id)
  if (!delivered) return Response.json({ error: 'reply_delivery_unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  return Response.json({ received: true }, { status: 200, headers: { 'cache-control': 'no-store' } })
}

