import { randomUUID } from 'node:crypto'
import { createServiceRoleClient } from '@/lib/supabase/server'
import { loadSuggestionsForOwner } from '@/lib/categorization/load'
import { suggestDestination } from '@/lib/categorization/destination-suggestions'
import { advanceExpenseCapture, directAction, hasExpenseIntent, optionAction, replyOptionIds, startExpenseCapture, startsExpense, type ExpenseCaptureAction, type ExpenseCaptureCopRates, type ExpenseCaptureReply, type ExpenseCaptureState } from '@/lib/expense-capture/conversation'
import { parseExpenseMessage } from '@/lib/expense-capture/expense-message'
import { bogotaToday, loadExpenseCaptureContext } from '@/lib/expense-capture/context'
import { getDailyCopReferenceRates } from '@/lib/finance/exchange-rates'
import { keyedDigest, getTelegramConfiguration, constantTimeTextEqual } from '@/lib/telegram/security'
import { decryptTelegramReply, encryptTelegramReply } from '@/lib/telegram/reply-cache'
import { buildInlineKeyboard, parseTelegramReply, serializeTelegramReply, type TelegramReplyPayload } from '@/lib/telegram/reply-payload'
import { telegramWelcomeMessage } from '@/lib/telegram/messages'
import { TELEGRAM_CONSENT_VERSION, TELEGRAM_INCOME_CONSENT_VERSION } from '@/lib/telegram/constants'
import { formatMovementSummary } from '@/lib/telegram/month-summary'
import { advanceIncome, incomeConfirmationOption, normalizeIncomeOption, startIncome, type IncomeContext, type IncomeReply, type IncomeState } from '@/lib/telegram/income-conversation'
import { normalizeExpenseOption, protectExpenseOptions } from '@/lib/telegram/expense-confirmation'
import { openTelegramDraft, sealTelegramDraft } from '@/lib/telegram/draft-envelope'
import { readReplacementDraft } from '@/lib/telegram/replacement-draft'
import { menuLabelForCallback, shouldAskToReplaceDraft, TELEGRAM_HELP, TELEGRAM_INLINE_MENU, TELEGRAM_MENU } from '@/lib/telegram/menu'
import type { Json } from '@/lib/types/database.types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_WEBHOOK_BYTES = 96 * 1024
const CONVERSATION_TTL_MS = 30 * 60 * 1000
const MAX_OPTION_LINES = 30
const MAX_TELEGRAM_TEXT = 2800
const WEBHOOK_EVENT_TTL_MS = 7 * 24 * 60 * 60 * 1000
const CONFIRMED_EXPENSE_REPLY = '✅ Gasto registrado en PlaENC.\n\nPuedes elegir «Registrar gasto» o escribir directamente otro, por ejemplo: «Gasté 5000 en café». También puedes volver al menú principal.'

type IncomingText = { kind: 'text'; updateId: number; chatId: number; text: string }
type IncomingCallback = { kind: 'callback'; updateId: number; chatId: number; callbackId: string; messageId: number | null; optionId: string }
type IncomingUpdate = IncomingText | IncomingCallback
type ProcessInput = { kind: 'text'; text: string } | { kind: 'option'; optionId: string }
type StoredConversation = { version: 1; capture: ExpenseCaptureState; option_ids: string[]; submission_id: string; replacement?: { text: string; previous_options: string[] } }
type StoredIncome = { version: 2; flow: 'income'; capture: IncomeState; option_ids: string[]; submission_id: string; last: string }

function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function unpackDraft(value: unknown, secret: string, owner: string) {
  return isRecord(value) && value.version === 3 ? openTelegramDraft(secret, owner, value) : { draft: value, plaintext: null }
}
function isUuid(value: unknown): value is string { return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) }
function isTelegramId(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value !== 0 }

function parseIncomingUpdate(payload: unknown): IncomingUpdate | null {
  if (!isRecord(payload) || !Number.isSafeInteger(payload.update_id) || (payload.update_id as number) < 0) return null
  const updateId = payload.update_id as number
  if (isRecord(payload.message)) {
    const message = payload.message
    if (!isRecord(message.chat) || message.chat.type !== 'private' || !isTelegramId(message.chat.id)
      || !isRecord(message.from) || !isTelegramId(message.from.id) || message.chat.id !== message.from.id) return null
    return {
      kind: 'text',
      updateId,
      chatId: message.chat.id,
      text: typeof message.text === 'string' ? message.text.trim().slice(0, 2000) : '',
    }
  }
  if (isRecord(payload.callback_query)) {
    const callback = payload.callback_query
    if (typeof callback.id !== 'string' || !callback.id || callback.id.length > 128) return null
    if (typeof callback.data !== 'string' || !callback.data || Buffer.byteLength(callback.data, 'utf8') > 64) return null
    if (!isRecord(callback.from) || !isTelegramId(callback.from.id) || !isRecord(callback.message) || !isRecord(callback.message.chat)) return null
    const chat = callback.message.chat
    if (chat.type !== 'private' || !isTelegramId(chat.id) || chat.id !== callback.from.id) return null
    return {
      kind: 'callback',
      updateId,
      chatId: chat.id,
      callbackId: callback.id,
      messageId: isTelegramId(callback.message.message_id) ? callback.message.message_id : null,
      optionId: callback.data,
    }
  }
  return null
}

function decodeConversation(value: unknown, secret: string, ownerId: string): StoredConversation | null {
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.capture) || !Array.isArray(value.option_ids)
    || !value.option_ids.every((item) => typeof item === 'string') || !isUuid(value.submission_id)) return null
  const state = value.capture
  const stages = ['awaiting_details_confirmation', 'awaiting_correction', 'awaiting_amount', 'awaiting_description', 'awaiting_destination', 'awaiting_account', 'awaiting_wallet', 'suggested_destination', 'awaiting_cop_rate', 'awaiting_confirmation', 'blocked']
  if (typeof state.stage !== 'string' || !stages.includes(state.stage) || typeof state.occurred_at !== 'string') return null
  if ('description' in state && typeof state.description !== 'string') return null
  if ('amount' in state && (typeof state.amount !== 'number' || !Number.isSafeInteger(state.amount) || state.amount <= 0)) return null
  if (state.stage === 'awaiting_wallet' && !isUuid(state.account_id)) return null
  if (state.stage === 'awaiting_cop_rate' || state.stage === 'awaiting_confirmation') {
    if (!isUuid(state.account_id) || !isUuid(state.category_id) || (state.wallet_id !== null && !isUuid(state.wallet_id))) return null
  }
  if (state.stage === 'awaiting_cop_rate') {
    if (typeof state.currency_code !== 'string' || !/^[A-Z]{3,5}$/.test(state.currency_code)) return null
  }
  if (state.stage === 'awaiting_confirmation') {
    if ('currency_code' in state && (typeof state.currency_code !== 'string' || !/^[A-Z]{3,5}$/.test(state.currency_code))) return null
    const hasRate = 'source_cop_rate' in state || 'source_cop_rate_date' in state || 'source_cop_rate_source' in state
    if (hasRate) {
      if (typeof state.source_cop_rate !== 'number' || !Number.isFinite(state.source_cop_rate) || state.source_cop_rate <= 0) return null
      if (typeof state.source_cop_rate_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(state.source_cop_rate_date)) return null
      if (!['cop', 'frankfurter_reference', 'manual'].includes(state.source_cop_rate_source as string)) return null
    }
  }
  const replacement = value.replacement === undefined ? undefined : readReplacementDraft(secret, ownerId, value.replacement)
  if (value.replacement !== undefined && !replacement) return null
  return { ...value, ...(replacement ? { replacement } : {}) } as unknown as StoredConversation
}

function decodeIncome(value: unknown): StoredIncome | null {
  if (!isRecord(value) || value.version !== 2 || value.flow !== 'income' || !isUuid(value.submission_id)
    || !isRecord(value.capture) || !Array.isArray(value.option_ids) || !value.option_ids.every((item) => typeof item === 'string')
    || typeof value.last !== 'string') return null
  const state = value.capture
  if (typeof state.stage !== 'string' || !['consent', 'input', 'details', 'account', 'wallet', 'category', 'rate', 'confirmation'].includes(state.stage)
    || typeof state.occurred_at !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(state.occurred_at)) return null
  if ('amount' in state && (typeof state.amount !== 'number' || !Number.isFinite(state.amount) || state.amount <= 0)) return null
  return value as unknown as StoredIncome
}

async function sendTelegramMessage(config: NonNullable<ReturnType<typeof getTelegramConfiguration>>, chatId: number, payload: TelegramReplyPayload, linked: boolean) {
  try {
    const body: Record<string, unknown> = {
      chat_id: chatId,
      text: (payload.text.startsWith('🌿 PLAENC') ? payload.text : `🌿 PLAENC · PLATA EN CONTEXTO\n\n${payload.text}`).slice(0, MAX_TELEGRAM_TEXT),
      link_preview_options: { is_disabled: true },
    }
    const keyboard = [...(payload.inline_keyboard ?? [])]
    if (linked && !keyboard.some((row) => row.some((button) => button.callback_data === 'nav:menu' || button.callback_data === 'nav:expense'))) keyboard.push([{ text: '🏠 Menú principal', callback_data: 'nav:menu' }])
    if (keyboard.length) body.reply_markup = { inline_keyboard: keyboard }
    const response = await fetch(`https://api.telegram.org/bot${config.botToken}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000), cache: 'no-store',
    })
    return response.ok
  } catch { return false }
}

async function answerTelegramCallback(config: NonNullable<ReturnType<typeof getTelegramConfiguration>>, callbackId: string) {
  try {
    await fetch(`https://api.telegram.org/bot${config.botToken}/answerCallbackQuery`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ callback_query_id: callbackId, text: 'Procesando tu elección…' }),
      signal: AbortSignal.timeout(5000), cache: 'no-store',
    })
  } catch { /* Telegram stops the button spinner even if the acknowledgement expires. */ }
}

async function clearCallbackKeyboard(config: NonNullable<ReturnType<typeof getTelegramConfiguration>>, chatId: number, messageId: number | null) {
  if (messageId === null) return
  try {
    await fetch(`https://api.telegram.org/bot${config.botToken}/editMessageReplyMarkup`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, message_id: messageId, reply_markup: { inline_keyboard: [] } }),
      signal: AbortSignal.timeout(5000), cache: 'no-store',
    })
  } catch { /* Removing old buttons is best effort. */ }
}

async function findSuggestion(service: ReturnType<typeof createServiceRoleClient>, userId: string, description: string) {
  const loaded = await loadSuggestionsForOwner(service, userId)
  if (loaded.unavailable) return undefined
  const suggestion = suggestDestination(description, 'Gasto', loaded.patterns)
  return suggestion ? `${suggestion.accountId}:${suggestion.walletId ?? ''}` : undefined
}

async function loadCopRatesForAction(
  state: ExpenseCaptureState,
  action: ExpenseCaptureAction,
  context: NonNullable<Awaited<ReturnType<typeof loadExpenseCaptureContext>>>,
): Promise<ExpenseCaptureCopRates | undefined> {
  const isForeignAccount = (accountId: string | null | undefined) => {
    const account = context.accounts.find((item) => item.id === accountId)
    return Boolean(account && account.currency_code !== 'COP')
  }
  let needed = false
  if (action.type === 'select_account') {
    const account = context.accounts.find((item) => item.id === action.account_id)
    needed = Boolean(account && !account.has_wallets && account.currency_code !== 'COP')
  } else if (action.type === 'select_wallet' && state.stage === 'awaiting_wallet') {
    needed = isForeignAccount(state.account_id)
  } else if (action.type === 'use_suggestion' && state.stage === 'suggested_destination') {
    const destination = context.destinations.find((item) => `${item.account_id}:${item.wallet_id ?? ''}` === state.destination_key)
    needed = isForeignAccount(destination?.account_id)
  }
  if (!needed) return undefined
  const codes = Array.from(new Set(context.accounts.map((account) => account.currency_code).filter((code) => code !== 'COP')))
  if (!codes.length) return {}
  try {
    const loaded = await getDailyCopReferenceRates(codes, bogotaToday())
    const rates: ExpenseCaptureCopRates = {}
    for (const code of codes) {
      const rate = loaded[code]
      if (rate && rate.source === 'frankfurter_reference' && Number.isFinite(rate.rateToCop)
        && rate.rateToCop > 0 && /^\d{4}-\d{2}-\d{2}$/.test(rate.rateDate)) {
        rates[code] = { rate_to_cop: rate.rateToCop, rate_date: rate.rateDate }
      }
    }
    return rates
  } catch {
    return {}
  }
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
  input: ProcessInput,
  rawState: unknown,
) {
  const context = await loadExpenseCaptureContext(service, userId)
  if (!context) throw new Error('Telegram expense context unavailable')
  const unpacked = rawState ? unpackDraft(rawState, config.linkSecret, userId) : null
  const stored = unpacked ? decodeConversation(unpacked.draft, config.linkSecret, userId) : null
  if (rawState && !stored) throw new Error('Telegram conversation unavailable')

  let reply: ExpenseCaptureReply | null = null
  let action: ExpenseCaptureAction | null = null
  let suggestionDescription: string | undefined
  let submissionId = stored ? stored.submission_id : randomUUID()
  let shouldAdvance = false
  let replacement: StoredConversation['replacement']

  if (input.kind === 'option') {
    if (!stored) {
      reply = { state: null, text: 'Este botón ya no está activo. Envía un nuevo gasto o escribe /start para ver las instrucciones.' }
    } else {
      if (stored.replacement && stored.option_ids.includes(input.optionId) && input.optionId === 'draft:replace') {
        submissionId = randomUUID()
        reply = startExpenseCapture(stored.replacement.text, bogotaToday())
      } else if (stored.replacement && stored.option_ids.includes(input.optionId) && input.optionId === 'draft:keep') {
        const labels: Record<string, string> = { confirm_details: 'Sí, es correcto', edit_details: 'Corregir', confirm: 'Confirmar', cancel: 'Cancelar', change_destination: 'Cambiar destino', use_suggestion: 'Usar destino' }
        const options = stored.replacement.previous_options.flatMap((id) => {
          const name = id.startsWith('account:') ? context.accounts.find((account) => account.id === id.slice(8))?.name : id.startsWith('wallet:') ? context.destinations.find((destination) => destination.wallet_id === id.slice(7))?.wallet_name : labels[id]
          return name ? [{ id, label: name }] : []
        })
        reply = { state: stored.capture, text: 'Seguimos con tu borrador anterior. Usa las opciones o continúa escribiendo.', options }
      } else {
      const normalizedOption = normalizeExpenseOption(input.optionId, stored.submission_id, stored.capture)
      const resolved = normalizedOption ? optionAction(normalizedOption) : null
      if (!resolved || !normalizedOption || !stored.option_ids.includes(normalizedOption)) {
        reply = { state: stored.capture, text: 'Este botón ya no está activo. Usa los botones del último mensaje o envía un nuevo gasto.' }
      } else {
        action = resolved
        if (resolved.type === 'confirm_details' && 'description' in stored.capture) {
          suggestionDescription = stored.capture.description
        }
        shouldAdvance = true
      }
      }
    }
  } else {
    const text = input.text
    const parsedBody = parseExpenseMessage(text)
    const replaceDraft = Boolean(stored && shouldAskToReplaceDraft(stored.capture.stage, parsedBody.ok, startsExpense(text), text))
    const awaitingChoice = Boolean(stored?.replacement && !/^cancelar$/i.test(text.trim()))
    if ((replaceDraft || awaitingChoice) && stored) {
      replacement = replaceDraft ? { text, previous_options: stored.replacement?.previous_options ?? stored.option_ids } : stored.replacement
      reply = { state: stored.capture, text: 'Ya tienes un gasto sin terminar. ¿Quieres reemplazarlo por este nuevo movimiento?', options: [{ id: 'draft:replace', label: 'Reemplazar borrador' }, { id: 'draft:keep', label: 'Continuar borrador' }] }
    }
    if (!replaceDraft && stored) {
      const capture = stored.capture
      if (capture.stage === 'awaiting_amount') suggestionDescription = capture.description
      else if (capture.stage === 'awaiting_description') suggestionDescription = text.trim()
      else if (capture.stage === 'awaiting_details_confirmation') {
        const resolved = directAction(capture, text, stored.option_ids)
        if (resolved.type === 'confirm_details') suggestionDescription = capture.description
        else if (resolved.type === 'text' && parsedBody.ok) suggestionDescription = parsedBody.description
      } else if (capture.stage === 'awaiting_correction' && parsedBody.ok) {
        suggestionDescription = parsedBody.description
      }
    } else if (hasExpenseIntent(text)) {
      if (parsedBody.ok) suggestionDescription = parsedBody.description
      else if (parsedBody.reason === 'missing_amount' && parsedBody.description) suggestionDescription = parsedBody.description
    }
    if (replaceDraft || awaitingChoice) {
      // Keep the existing submission until the member explicitly chooses.
    } else if (!stored) {
      submissionId = randomUUID()
      if (!hasExpenseIntent(text)) reply = { state: null, text: 'Para registrar un gasto, escribe por ejemplo: «Gasté 1800 en almuerzo». No registré nada.' }
      else {
        reply = startExpenseCapture(text, bogotaToday())
      }
    } else {
      action = directAction(stored.capture, text, stored.option_ids)
      shouldAdvance = true
    }
  }

  let suggestedKey: string | undefined
  if (suggestionDescription) suggestedKey = await findSuggestion(service, userId, suggestionDescription)
  if (shouldAdvance && stored && action) {
    const copRates = await loadCopRatesForAction(stored.capture, action, context)
    reply = advanceExpenseCapture(stored.capture, action, context.accounts, context.destinations, suggestedKey, copRates)
  }
  if (!reply) throw new Error('Telegram expense reply unavailable')

  if (reply.confirmation) {
    const confirmation = reply.confirmation
    const replyEnvelope = encryptTelegramReply(config.linkSecret, CONFIRMED_EXPENSE_REPLY)
    const args = {
      p_user_id: userId, p_chat_hash: chatHash, p_update_id: String(updateId), p_submission_id: submissionId,
      p_occurred_at: confirmation.occurred_at, p_amount: confirmation.amount, p_description: confirmation.description,
      p_account_id: confirmation.account_id, p_wallet_id: confirmation.wallet_id, p_category_id: confirmation.category_id,
      p_source_cop_rate: confirmation.source_cop_rate,
      p_source_cop_rate_date: confirmation.source_cop_rate_date,
      p_source_cop_rate_source: confirmation.source_cop_rate_source,
      p_reply_envelope: replyEnvelope,
    }
    const { data, error } = unpacked?.plaintext
      ? await service.rpc('confirm_telegram_expense_encrypted', { ...args, p_revealed_draft: unpacked.plaintext })
      : await service.rpc('confirm_telegram_expense', args)
    if (error || !data?.[0]?.transaction_id) throw new Error('Telegram expense confirmation unavailable')
    return
  }

  const optionIds = replyOptionIds(reply, stored ? { state: stored.capture, option_ids: stored.option_ids } : null, MAX_OPTION_LINES)
  const next = reply.state ? { version: 1, capture: reply.state, option_ids: optionIds, submission_id: submissionId, ...(replacement ? { replacement } : {}) } satisfies StoredConversation : null
  const visibleOptions = (reply.options ?? []).slice(0, MAX_OPTION_LINES)
  const replyText = formatReply(reply.text, visibleOptions).slice(0, MAX_TELEGRAM_TEXT)
  const keyboard = buildInlineKeyboard(reply.state ? protectExpenseOptions(visibleOptions, submissionId, reply.state) : visibleOptions)
  const payload: TelegramReplyPayload = keyboard.length
    ? { text: replyText, inline_keyboard: keyboard }
    : { text: replyText }
  const { data: saved, error } = await service.rpc('save_telegram_webhook_reply', {
    p_update_id: String(updateId),
    p_user_id: userId,
    p_conversation_state: next ? sealTelegramDraft(config.linkSecret, userId, next) as unknown as Json : null,
    p_conversation_expires_at: next ? new Date(Date.now() + CONVERSATION_TTL_MS).toISOString() : null,
    p_reply_envelope: encryptTelegramReply(config.linkSecret, serializeTelegramReply(payload)),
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
  let payload: TelegramReplyPayload
  try { payload = parseTelegramReply(decryptTelegramReply(config.linkSecret, event.reply_envelope)) }
  catch { await releaseEvent(service, updateId); return false }
  if (!await sendTelegramMessage(config, chatId, payload, userId !== null)) {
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

async function respondWithoutChangingDraft(service: ReturnType<typeof createServiceRoleClient>, config: NonNullable<ReturnType<typeof getTelegramConfiguration>>, updateId: number, chatId: number, userId: string, payload: TelegramReplyPayload) {
  const { data, error } = await service.from('telegram_webhook_events').update({ reply_envelope: encryptTelegramReply(config.linkSecret, serializeTelegramReply(payload)) }).eq('update_id', String(updateId)).eq('user_id', userId).not('claimed_at', 'is', null).is('processed_at', null).is('reply_envelope', null).select('update_id').maybeSingle()
  if (error || !data) throw new Error('Telegram reply unavailable')
  return deliverStoredReply(service, config, updateId, chatId, userId)
}

async function processIncomeMessage(service: ReturnType<typeof createServiceRoleClient>, config: NonNullable<ReturnType<typeof getTelegramConfiguration>>, userId: string, chatHash: string, updateId: number, rawState: unknown, input: string, isCallback: boolean, authorized: boolean) {
  const unpacked = rawState ? unpackDraft(rawState, config.linkSecret, userId) : null
  const existing = unpacked ? decodeIncome(unpacked.draft) : null
  if (rawState && !existing) return false
  const state = existing?.capture ?? startIncome(bogotaToday(), authorized).state!
  const needsContext = !['input', 'consent'].includes(state.stage) && (state.stage !== 'details' || input === 'income:details')
  const [base, categoriesResult] = needsContext ? await Promise.all([
    loadExpenseCaptureContext(service, userId),
    service.from('categories').select('id,name').eq('user_id', userId).eq('is_active', true).order('name'),
  ]) : [{ accounts: [], destinations: [] }, { data: [], error: null }]
  if (!base || categoriesResult.error) throw new Error('Telegram income context unavailable')
  const accountId = input.startsWith('income:account:') ? input.slice('income:account:'.length) : state.account_id
  const selectedAccount = base.accounts.find((account) => account.id === accountId)
  const code = selectedAccount?.currency_code
  const selectedWalletId = input.startsWith('income:wallet:') ? input.slice('income:wallet:'.length) : null
  const completesLocation = input.startsWith('income:category:')
    || (input.startsWith('income:account:') && !selectedAccount?.has_wallets && base.destinations.some((item) => item.account_id === accountId && !item.wallet_id && item.category_id))
    || (selectedWalletId !== null && base.destinations.some((item) => item.account_id === accountId && item.wallet_id === selectedWalletId && item.category_id))
  const rates: ExpenseCaptureCopRates = {}
  if (code && code !== 'COP' && completesLocation) {
    try {
      const result = (await getDailyCopReferenceRates([code], bogotaToday()))[code]
      if (result?.source === 'frankfurter_reference' && Number.isFinite(result.rateToCop) && result.rateToCop > 0) rates[code] = { rate_to_cop: result.rateToCop, rate_date: result.rateDate }
    } catch { /* The conversation will request a manual reference rate. */ }
  }
  const context: IncomeContext = { ...base, categories: categoriesResult.data ?? [], rates }
  const submissionId = existing?.submission_id ?? randomUUID()
  const previousReply = existing ? parseTelegramReply(decryptTelegramReply(config.linkSecret, existing.last)) : null
  let reply: IncomeReply
  if (!existing && (input === 'income:start' || !authorized)) reply = startIncome(bogotaToday(), authorized)
  else if (isCallback && (!existing || !existing.option_ids.includes(input))) reply = previousReply ? { state, text: 'Esta opción ya no está activa. Continúa desde el último mensaje.', options: previousReply.inline_keyboard?.flat().map((button) => ({ id: button.callback_data, label: button.text })) } : startIncome(bogotaToday())
  else if (state.stage === 'consent' && input === 'income:allow' && !isCallback) reply = startIncome(state.occurred_at)
  else {
    if (state.stage === 'consent' && input === 'income:allow' && isCallback && existing?.option_ids.includes(input)) {
      const { data, error } = await service.from('telegram_connections').update({ income_consent_version: TELEGRAM_INCOME_CONSENT_VERSION, income_consented_at: new Date().toISOString() }).eq('user_id', userId).eq('chat_hash', chatHash).select('user_id').maybeSingle()
      if (error || !data) throw new Error('Telegram income consent unavailable')
    } else if (!authorized && state.stage !== 'consent') throw new Error('Telegram income consent unavailable')
    reply = advanceIncome(state, normalizeIncomeOption(input, submissionId, state), context)
  }
  if (previousReply && reply.state === state && !reply.confirm && state.stage !== 'input' && state.stage !== 'rate' && state.stage !== 'consent') {
    reply = { state, text: `Usa las opciones para continuar.\n\n${previousReply.text}`, options: previousReply.inline_keyboard?.flat().map((button) => ({ id: button.callback_data, label: button.text })) }
  }
  if (reply.confirm && reply.state && reply.state.occurred_at !== bogotaToday()) {
    reply = { state: { ...reply.state, stage: 'details', occurred_at: bogotaToday() }, text: `El día cambió mientras preparabas el ingreso. La nueva fecha es ${bogotaToday()}. Vuelve a revisar el monto, la descripción y el destino antes de confirmar.\n\nMonto: ${reply.state.amount?.toLocaleString('es-CO', { maximumFractionDigits: 2 })}\nDescripción: ${reply.state.description}`, options: [{ id: 'income:details', label: 'Revisar destino' }, { id: 'income:edit', label: 'Corregir' }, { id: 'income:cancel', label: 'Cancelar' }] }
  }
  if (reply.confirm) {
    const capture = reply.state!
    if (!capture.amount || !capture.description || !capture.account_id || !capture.category_id || !capture.source_cop_rate || !capture.source_cop_rate_date || !capture.source_cop_rate_source) throw new Error('Telegram income draft incomplete')
    const receipt = `✅ Ingreso registrado en PlaENC\n\n${capture.description} · ${capture.amount.toLocaleString('es-CO', { maximumFractionDigits: 2 })} ${capture.currency_code}\n\nPuedes elegir «Registrar ingreso» o escribir otro, por ejemplo: «Recibí 500.000 por salario». Toca «Menú principal» para ver más opciones.`
    const args = {
      p_user_id: userId, p_chat_hash: chatHash, p_update_id: String(updateId), p_submission_id: submissionId,
      p_occurred_at: capture.occurred_at, p_amount: capture.amount, p_description: capture.description,
      p_account_id: capture.account_id, p_wallet_id: capture.wallet_id ?? null, p_category_id: capture.category_id,
      p_source_cop_rate: capture.source_cop_rate, p_source_cop_rate_date: capture.source_cop_rate_date, p_source_cop_rate_source: capture.source_cop_rate_source,
      p_reply_envelope: encryptTelegramReply(config.linkSecret, receipt),
    }
    const { data, error } = unpacked?.plaintext
      ? await service.rpc('confirm_telegram_income_encrypted', { ...args, p_revealed_draft: unpacked.plaintext })
      : await service.rpc('confirm_telegram_income', args)
    if (error || !data?.[0]?.transaction_id) throw new Error('Telegram income confirmation unavailable')
    return true
  }
  const allOptions = (reply.options ?? []).map((option) => option.id === 'income:confirm' && reply.state ? { ...option, id: incomeConfirmationOption(submissionId, reply.state) } : option)
  const truncated = allOptions.length > MAX_OPTION_LINES
  const cancelOption = allOptions.find((option) => option.id === 'income:cancel')
  const options = truncated && cancelOption ? [...allOptions.filter((option) => option.id !== 'income:cancel').slice(0, MAX_OPTION_LINES - 1), cancelOption] : allOptions.slice(0, MAX_OPTION_LINES)
  const payload: TelegramReplyPayload = { text: `${reply.text}${truncated ? '\n\nSi no encuentras una opción, continúa en PlaENC.' : ''}`.slice(0, MAX_TELEGRAM_TEXT), inline_keyboard: buildInlineKeyboard(options) }
  const next: StoredIncome | null = reply.state ? { version: 2, flow: 'income', capture: reply.state, option_ids: options.map((option) => option.id), submission_id: submissionId, last: encryptTelegramReply(config.linkSecret, serializeTelegramReply(payload)) } : null
  const { data, error } = await service.rpc('save_telegram_webhook_reply', { p_update_id: String(updateId), p_user_id: userId, p_conversation_state: next ? sealTelegramDraft(config.linkSecret, userId, next) as unknown as Json : null, p_conversation_expires_at: next ? new Date(Date.now() + CONVERSATION_TTL_MS).toISOString() : null, p_reply_envelope: encryptTelegramReply(config.linkSecret, serializeTelegramReply(payload)) })
  if (error || !data) throw new Error('Telegram income reply unavailable')
  return true
}

async function resumeDraft(service: ReturnType<typeof createServiceRoleClient>, userId: string, config: NonNullable<ReturnType<typeof getTelegramConfiguration>>): Promise<TelegramReplyPayload> {
  const { data, error } = await service.from('telegram_conversations').select('state').eq('user_id', userId).gt('expires_at', new Date().toISOString()).maybeSingle()
  if (error) throw new Error('Telegram draft unavailable')
  const stateValue = data ? unpackDraft(data.state, config.linkSecret, userId).draft : null
  const income = stateValue ? decodeIncome(stateValue) : null
  if (income) return parseTelegramReply(decryptTelegramReply(config.linkSecret, income.last))
  const stored = stateValue ? decodeConversation(stateValue, config.linkSecret, userId) : null
  if (!stored) return { text: 'No tienes un borrador activo. Elige una opción del menú para empezar.' }
  if (stored.replacement) return { text: 'Tienes un gasto pendiente y un movimiento nuevo. Elige cuál quieres conservar.', inline_keyboard: buildInlineKeyboard([{ id: 'draft:replace', label: 'Reemplazar borrador' }, { id: 'draft:keep', label: 'Continuar borrador' }]) }
  const prompts: Record<string, string> = {
    awaiting_amount: 'Envía el monto del gasto.', awaiting_description: 'Envía la descripción del gasto.',
    awaiting_correction: 'Envía de nuevo el monto y la descripción corregidos.',
    awaiting_details_confirmation: 'Revisa el monto y la descripción en el mensaje anterior.',
    awaiting_account: 'Elige la cuenta del gasto.', awaiting_wallet: 'Elige el bolsillo del gasto.',
    suggested_destination: 'Elige si deseas usar el destino sugerido.', awaiting_cop_rate: 'Envía la tasa de referencia en COP.',
    awaiting_confirmation: 'Revisa el resumen anterior antes de confirmar.',
  }
  const context = await loadExpenseCaptureContext(service, userId)
  if (!context) throw new Error('Telegram draft unavailable')
  const labels: Record<string, string> = { confirm_details: 'Sí, es correcto', edit_details: 'Corregir', confirm: 'Confirmar', cancel: 'Cancelar', change_destination: 'Cambiar destino', use_suggestion: 'Usar destino' }
  const options = stored.option_ids.flatMap((id) => {
    const name = id.startsWith('account:') ? context.accounts.find((account) => account.id === id.slice(8))?.name : id.startsWith('wallet:') ? context.destinations.find((destination) => destination.wallet_id === id.slice(7))?.wallet_name : labels[id]
    return name ? [{ id, label: name }] : []
  })
  const state = stored.capture
  const details = 'amount' in state && 'description' in state ? `\n\nMonto: ${state.amount.toLocaleString('es-CO')}${'currency_code' in state ? ` ${state.currency_code}` : ''}\nDescripción: ${state.description}` : ''
  const destination = state.stage === 'awaiting_confirmation' ? context.destinations.find((item) => item.account_id === state.account_id && item.wallet_id === state.wallet_id) : undefined
  const account = state.stage === 'awaiting_confirmation' ? context.accounts.find((item) => item.id === state.account_id) : undefined
  const location = destination && account ? `\nDestino: ${account.name}${destination.wallet_name ? ` / ${destination.wallet_name}` : ''}\nCategoría: ${destination.category_name ?? 'No disponible'}\nFecha: ${state.occurred_at}` : ''
  const rate = state.stage === 'awaiting_confirmation' && state.currency_code !== 'COP' ? `\nReferencia: 1 ${state.currency_code} = ${state.source_cop_rate.toLocaleString('es-CO')} COP (${state.source_cop_rate_date})` : ''
  return { text: `CONTINUAR BORRADOR\n\n${prompts[state.stage] ?? 'Continúa con tu gasto o escribe cancelar.'}${details}${location}${rate}`, inline_keyboard: buildInlineKeyboard(protectExpenseOptions(options, stored.submission_id, state)) }
}

async function respondWithMovementSummary(service: ReturnType<typeof createServiceRoleClient>, config: NonNullable<ReturnType<typeof getTelegramConfiguration>>, updateId: number, chatId: number, userId: string, view: 'month' | 'today') {
  const today = bogotaToday()
  const accounts: { id: string; currency_code: string }[] = []
  const transactions: { type: string; amount: number; destination_amount: number | null; occurred_at: string; account_id: string; destination_account_id: string | null; category_id: string | null }[] = []
  for (let offset = 0; ; offset += 500) {
    const page = await service.from('accounts').select('id,currency_code').eq('user_id', userId).order('id').range(offset, offset + 499)
    if (page.error) throw new Error('Telegram summary unavailable')
    accounts.push(...(page.data ?? []))
    if ((page.data?.length ?? 0) < 500) break
  }
  for (let offset = 0; ; offset += 500) {
    const page = await service.from('transactions').select('type,amount,destination_amount,occurred_at,account_id,destination_account_id,category_id').eq('user_id', userId).eq('status', 'confirmada').gte('occurred_at', `${today.slice(0, 7)}-01`).lte('occurred_at', today).order('id').range(offset, offset + 499)
    if (page.error) throw new Error('Telegram summary unavailable')
    transactions.push(...(page.data ?? []))
    if ((page.data?.length ?? 0) < 500) break
  }
  const accountIds = new Set(accounts.map((account) => account.id))
  if (transactions.some((movement) => !accountIds.has(movement.account_id) || (movement.type === 'Transferencia' && movement.destination_account_id && !accountIds.has(movement.destination_account_id)))) throw new Error('Telegram summary account unavailable')
  const keyboard = buildInlineKeyboard([{ id: 'summary:today', label: 'Ver hoy' }, { id: 'summary:month', label: 'Ver este mes' }])
  const text = formatMovementSummary(transactions, new Map(accounts.map((account) => [account.id, account.currency_code])), today, view)
  const payload: TelegramReplyPayload = { text: text.length > MAX_TELEGRAM_TEXT - 80 ? 'Tu resumen contiene muchas monedas para mostrarlo completo aquí. Consulta «Así se movió tu mes» en PlaENC.' : text, inline_keyboard: keyboard }
  const { data, error } = await service.from('telegram_webhook_events').update({ reply_envelope: encryptTelegramReply(config.linkSecret, serializeTelegramReply(payload)) }).eq('update_id', String(updateId)).eq('user_id', userId).not('claimed_at', 'is', null).is('processed_at', null).is('reply_envelope', null).select('update_id').maybeSingle()
  if (error || !data) throw new Error('Telegram summary unavailable')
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
  const incoming = parseIncomingUpdate(payload)
  if (!incoming) return Response.json({ received: true }, { status: 200 })
  const callbackFeedback = incoming.kind === 'callback'
    ? Promise.all([answerTelegramCallback(config, incoming.callbackId), clearCallbackKeyboard(config, incoming.chatId, incoming.messageId)])
    : null
  const updateId = incoming.updateId
  const chatId = incoming.chatId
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

  if (callbackFeedback) await callbackFeedback

  const chatHash = keyedDigest(config.chatHashSecret, String(chatId))
  const startMatch = incoming.kind === 'text' ? /^\/start(?:@[A-Za-z0-9_]+)?(?:\s+([0-9]{8}))?$/i.exec(incoming.text) : null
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
    let delivered = false
    try { delivered = await respondWithoutChangingDraft(service, config, updateId, chatId, existing.user_id, { text: linkedMessage }) }
    catch { await releaseEvent(service, updateId) }
    return delivered ? Response.json({ received: true }, { status: 200, headers: { 'cache-control': 'no-store' } }) : Response.json({ error: 'reply_delivery_unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  }

  const { data: connection, error: connectionError } = await service.from('telegram_connections').select('user_id, consent_version, income_consent_version').eq('chat_hash', chatHash).maybeSingle()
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
  const menuText = incoming.kind === 'text' ? incoming.text : menuLabelForCallback(incoming.optionId)
  if (menuText === TELEGRAM_MENU.resume) {
    try {
      const payload = await resumeDraft(service, connection.user_id, config)
      const delivered = await respondWithoutChangingDraft(service, config, updateId, chatId, connection.user_id, payload)
      return delivered ? Response.json({ received: true }, { status: 200 }) : Response.json({ error: 'reply_delivery_unavailable' }, { status: 503 })
    } catch { await releaseEvent(service, updateId); return Response.json({ error: 'message_unavailable' }, { status: 503 }) }
  }
  const menuReply = menuText === TELEGRAM_MENU.home ? 'MENÚ PRINCIPAL\n\n¿Qué quieres hacer hoy? Elige una opción. Si tienes un borrador, seguirá disponible.'
    : menuText === TELEGRAM_MENU.help ? TELEGRAM_HELP
    : menuText === TELEGRAM_MENU.expense ? 'REGISTRAR GASTO\n\nEscribe el monto y la descripción, por ejemplo: «Gasté 5000 en café». Si ya tienes un borrador, podrás elegir si deseas conservarlo.'
    : null
  if (menuReply) {
    try {
      const delivered = await respondWithoutChangingDraft(service, config, updateId, chatId, connection.user_id, { text: menuReply, ...(menuText === TELEGRAM_MENU.home ? { inline_keyboard: TELEGRAM_INLINE_MENU } : {}) })
      return delivered ? Response.json({ received: true }, { status: 200 }) : Response.json({ error: 'reply_delivery_unavailable' }, { status: 503 })
    } catch { await releaseEvent(service, updateId); return Response.json({ error: 'message_unavailable' }, { status: 503 }) }
  }
  const summaryView = incoming.kind === 'callback'
    ? incoming.optionId === 'summary:today' || menuText === TELEGRAM_MENU.today ? 'today' : incoming.optionId === 'summary:month' || menuText === TELEGRAM_MENU.month ? 'month' : null
    : menuText === TELEGRAM_MENU.today ? 'today' : menuText === TELEGRAM_MENU.month ? 'month' : /^\/(?:mes|hoy)(?:@[A-Za-z0-9_]+)?$/i.test(menuText) ? menuText.toLowerCase().startsWith('/hoy') ? 'today' : 'month' : null
  if (summaryView) {
    try {
      const delivered = await respondWithMovementSummary(service, config, updateId, chatId, connection.user_id, summaryView)
      return delivered ? Response.json({ received: true }, { status: 200 }) : Response.json({ error: 'reply_delivery_unavailable' }, { status: 503 })
    } catch {
      await releaseEvent(service, updateId)
      return Response.json({ error: 'summary_unavailable' }, { status: 503 })
    }
  }
  if (!config.expenseCaptureEnabled) {
    const delivered = await respondToWebhook(service, config, updateId, chatId, connection.user_id, 'El registro de movimientos por Telegram está pausado. No procesé ni guardé tu mensaje.')
    return delivered ? Response.json({ received: true }, { status: 200, headers: { 'cache-control': 'no-store' } }) : Response.json({ error: 'reply_delivery_unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  }
  if (incoming.kind === 'text' && !incoming.text) {
    const delivered = await respondToWebhook(service, config, updateId, chatId, connection.user_id, 'Por ahora solo puedo procesar texto y botones. No registré ningún movimiento.')
    return delivered ? Response.json({ received: true }, { status: 200, headers: { 'cache-control': 'no-store' } }) : Response.json({ error: 'reply_delivery_unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  }
  const { data: draftRow, error: draftError } = await service.from('telegram_conversations').select('state').eq('user_id', connection.user_id).gt('expires_at', new Date().toISOString()).maybeSingle()
  if (draftError) { await releaseEvent(service, updateId); return Response.json({ error: 'message_unavailable' }, { status: 503 }) }
  let decodedDraft: unknown
  try { decodedDraft = draftRow ? unpackDraft(draftRow.state, config.linkSecret, connection.user_id).draft : null }
  catch { await releaseEvent(service, updateId); return Response.json({ error: 'message_unavailable' }, { status: 503 }) }
  const incomeDraft = decodedDraft ? decodeIncome(decodedDraft) : null
  const directIncome = incoming.kind === 'text' && /^(?:(?:recib[ií]|ingres[eé]|gan[eé])|me\s+pagaron)\s+/i.test(incoming.text)
  const startIncomeRequested = menuText === TELEGRAM_MENU.income
  const incomeCallback = incoming.kind === 'callback' && incoming.optionId.startsWith('income:')
  if (incomeDraft || directIncome || startIncomeRequested || incomeCallback) {
    if ((draftRow && !incomeDraft) || (incomeDraft && (startIncomeRequested || (incoming.kind === 'text' && startsExpense(incoming.text))))) {
      try {
        const delivered = await respondWithoutChangingDraft(service, config, updateId, chatId, connection.user_id, { text: 'Tienes un borrador en curso. Usa «Continuar borrador» o escribe «cancelar» antes de empezar otro movimiento.' })
        return delivered ? Response.json({ received: true }, { status: 200 }) : Response.json({ error: 'reply_delivery_unavailable' }, { status: 503 })
      } catch { await releaseEvent(service, updateId); return Response.json({ error: 'message_unavailable' }, { status: 503 }) }
    }
    const incomeInput = startIncomeRequested ? 'income:start' : incoming.kind === 'callback' ? incoming.optionId : incoming.text
    try {
      await processIncomeMessage(service, config, connection.user_id, chatHash, updateId, draftRow?.state ?? null, incomeInput, incoming.kind === 'callback' && !startIncomeRequested, connection.income_consent_version === TELEGRAM_INCOME_CONSENT_VERSION)
      const delivered = await deliverStoredReply(service, config, updateId, chatId, connection.user_id)
      return delivered ? Response.json({ received: true }, { status: 200 }) : Response.json({ error: 'reply_delivery_unavailable' }, { status: 503 })
    } catch { await releaseEvent(service, updateId); return Response.json({ error: 'message_unavailable' }, { status: 503 }) }
  }
  const input: ProcessInput = incoming.kind === 'callback'
    ? { kind: 'option', optionId: incoming.optionId }
    : { kind: 'text', text: incoming.text }
  try { await processExpenseMessage(service, config, connection.user_id, chatHash, updateId, input, draftRow?.state ?? null) }
  catch {
    await releaseEvent(service, updateId)
    return Response.json({ error: 'message_unavailable' }, { status: 503 })
  }
  const delivered = await deliverStoredReply(service, config, updateId, chatId, connection.user_id)
  if (!delivered) return Response.json({ error: 'reply_delivery_unavailable' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  return Response.json({ received: true }, { status: 200, headers: { 'cache-control': 'no-store' } })
}
