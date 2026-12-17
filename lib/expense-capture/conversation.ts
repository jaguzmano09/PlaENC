import { parseExpenseMessage } from './expense-message.ts'

export type ExpenseCaptureAccount = { id: string; name: string; has_wallets: boolean; currency_code: string }
export type ExpenseCaptureDestination = {
  account_id: string
  wallet_id: string | null
  wallet_name: string | null
  category_id: string | null
  category_name: string | null
  budget_assigned: boolean
}
export type ExpenseCaptureCopRate = { rate_to_cop: number; rate_date: string }
export type ExpenseCaptureCopRates = Record<string, ExpenseCaptureCopRate>

type CopRateSource = 'cop' | 'frankfurter_reference' | 'manual'

type DestinationSelection = {
  amount: number
  description: string
  occurred_at: string
  account_id: string
  wallet_id: string | null
  category_id: string
  currency_code: string
}

export type ExpenseCaptureState =
  | { stage: 'awaiting_details_confirmation'; amount: number; description: string; occurred_at: string }
  | { stage: 'awaiting_correction'; occurred_at: string }
  | { stage: 'awaiting_amount'; description: string; occurred_at: string }
  | { stage: 'awaiting_description'; amount: number; occurred_at: string }
  | { stage: 'awaiting_destination'; amount: number; description: string; occurred_at: string }
  | { stage: 'awaiting_account'; amount: number; description: string; occurred_at: string }
  | { stage: 'awaiting_wallet'; amount: number; description: string; occurred_at: string; account_id: string }
  | { stage: 'suggested_destination'; amount: number; description: string; occurred_at: string; destination_key: string }
  | ({ stage: 'awaiting_cop_rate' } & DestinationSelection)
  | ({
      stage: 'awaiting_confirmation'
      source_cop_rate: number
      source_cop_rate_date: string
      source_cop_rate_source: CopRateSource
    } & DestinationSelection)
  | { stage: 'blocked'; reason: 'no_eligible_destination' | 'destination_not_eligible'; amount: number; description: string; occurred_at: string }

export type ExpenseCaptureAction =
  | { type: 'text'; text: string }
  | { type: 'confirm_details' }
  | { type: 'edit_details' }
  | { type: 'use_suggestion' }
  | { type: 'change_destination' }
  | { type: 'select_account'; account_id: string }
  | { type: 'select_wallet'; wallet_id: string }
  | { type: 'confirm' }
  | { type: 'cancel' }

export type ExpenseCaptureConfirmation = {
  occurred_at: string
  amount: number
  description: string
  account_id: string
  wallet_id: string | null
  category_id: string
  currency_code: string
  source_cop_rate: number
  source_cop_rate_date: string
  source_cop_rate_source: CopRateSource
}

export type ExpenseCaptureReply = {
  state: ExpenseCaptureState | null
  text: string
  options?: { id: string; label: string }[]
  confirmation?: ExpenseCaptureConfirmation
}

type ParsedExpense = { amount: number; description: string; occurred_at: string }
const destinationKey = (accountId: string, walletId: string | null) => `${accountId}:${walletId ?? ''}`
const destinationEligible = (destination: ExpenseCaptureDestination) => Boolean(destination.category_id && destination.category_name && destination.budget_assigned)
const cancelOption = [{ id: 'cancel', label: 'Cancelar' }]
const detailsOptions = [
  { id: 'confirm_details', label: 'Sí, es correcto' },
  { id: 'edit_details', label: 'Corregir' },
  { id: 'cancel', label: 'Cancelar' },
]
const confirmationOptions = [
  { id: 'confirm', label: 'Confirmar' },
  { id: 'change_destination', label: 'Cambiar destino' },
  { id: 'cancel', label: 'Cancelar' },
]

function formatAmount(amount: number, currencyCode?: string) {
  if (!currencyCode) return amount.toLocaleString('es-CO')
  if (currencyCode === 'COP') return `$${amount.toLocaleString('es-CO')} COP`
  return `${amount.toLocaleString('es-CO')} ${currencyCode}`
}

function accountLabel(account: ExpenseCaptureAccount) {
  return account.currency_code === 'COP' ? account.name : `${account.name} (${account.currency_code})`
}

function normalizeTypedChoice(text: string) {
  return text.trim().toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[.,;!?]+/g, ' ').replace(/\s+/g, ' ').trim()
}

function matchesTypedAccount(account: ExpenseCaptureAccount, text: string) {
  const typed = normalizeTypedChoice(text)
  return typed === normalizeTypedChoice(account.name) || typed === normalizeTypedChoice(accountLabel(account))
}

function locationLabel(account: ExpenseCaptureAccount, destination: ExpenseCaptureDestination) {
  return destination.wallet_name ? `${account.name} / ${destination.wallet_name}` : account.name
}

function reviewDetails(parsed: ParsedExpense): ExpenseCaptureReply {
  return {
    state: { stage: 'awaiting_details_confirmation', ...parsed },
    text: `🌿 PLAENC · NUEVO GASTO\n\nMonto: ${formatAmount(parsed.amount)}\nDescripción: ${parsed.description}\n\n¿Es correcto?`,
    options: detailsOptions,
  }
}

function correctionPrompt(occurredAt: string): ExpenseCaptureReply {
  return {
    state: { stage: 'awaiting_correction', occurred_at: occurredAt },
    text: 'Entendido. Envía de nuevo el gasto con el monto y la descripción corregidos, por ejemplo: «12000 en almuerzo».',
    options: cancelOption,
  }
}

function resumeDetails(occurredAt: string, text: string): ExpenseCaptureReply {
  const parsed = parseExpenseMessage(text)
  if (parsed.ok) return reviewDetails({ amount: parsed.amount, description: parsed.description, occurred_at: occurredAt })
  if (parsed.reason === 'missing_amount' && parsed.description) {
    return { state: { stage: 'awaiting_amount', description: parsed.description, occurred_at: occurredAt }, text: `¿Cuánto pagaste por «${parsed.description}»?` }
  }
  if (parsed.reason === 'missing_description') {
    return { state: { stage: 'awaiting_description', amount: parsed.amount, occurred_at: occurredAt }, text: `¿Qué pagaste con los ${formatAmount(parsed.amount)}?` }
  }
  return {
    state: { stage: 'awaiting_correction', occurred_at: occurredAt },
    text: parsed.reason === 'missing_amount'
      ? 'Dime el monto y la descripción, por ejemplo: «12000 en almuerzo».'
      : 'No pude leer el monto con seguridad. Envía el gasto corregido, por ejemplo: «12000 en almuerzo».',
    options: cancelOption,
  }
}

function withNotice(reply: ExpenseCaptureReply, notice: string): ExpenseCaptureReply {
  return { ...reply, text: `${notice}\n\n${reply.text}` }
}

function promptForAccounts(state: ParsedExpense, accounts: ExpenseCaptureAccount[]): ExpenseCaptureReply {
  if (!accounts.length) return {
    state: { ...state, stage: 'blocked', reason: 'no_eligible_destination' },
    text: 'No encuentro cuentas activas para registrar este gasto. Revísalas en PlaENC y vuelve a intentarlo.',
  }
  return {
    state: { ...state, stage: 'awaiting_account' },
    text: '¿Desde qué cuenta quieres registrar este gasto?',
    options: accounts.map((account) => ({ id: `account:${account.id}`, label: accountLabel(account) })),
  }
}

function promptForWallets(
  state: ParsedExpense,
  accountId: string,
  accounts: ExpenseCaptureAccount[],
  destinations: ExpenseCaptureDestination[],
  notice?: string,
): ExpenseCaptureReply {
  const account = accounts.find((item) => item.id === accountId)
  if (!account) return withNotice(promptForAccounts(state, accounts), 'No pude validar esa cuenta. Elige nuevamente una cuenta.')
  const wallets = destinations.filter((item) => item.account_id === account.id && item.wallet_id)
  if (!wallets.length) {
    return withNotice(promptForAccounts(state, accounts), `La cuenta «${accountLabel(account)}» no tiene bolsillos activos para registrar gastos. Elige otra cuenta.`)
  }
  return {
    state: { ...state, stage: 'awaiting_wallet', account_id: account.id },
    text: `${notice ? `${notice}\n\n` : ''}✓ Cuenta elegida: ${accountLabel(account)}\n\n¿En qué bolsillo salió el dinero?`,
    options: wallets.map((wallet) => ({ id: `wallet:${wallet.wallet_id}`, label: wallet.wallet_name ?? 'Bolsillo' })),
  }
}

function ineligibilityMessage(destination: ExpenseCaptureDestination, location: string) {
  if (!destination.category_id || !destination.category_name) {
    return `«${location}» no tiene una categoría asignada. Registra primero un ingreso o una transferencia en ese destino.`
  }
  return `«${location}» tiene la categoría «${destination.category_name}», pero no tiene presupuesto asignado para este mes. Registra un ingreso o recibe una transferencia en ese destino.`
}

function finalReview(
  state: ParsedExpense,
  destination: ExpenseCaptureDestination,
  account: ExpenseCaptureAccount,
  rate: { rate_to_cop: number; rate_date: string; source: CopRateSource },
): ExpenseCaptureReply {
  const target: ExpenseCaptureState = {
    amount: state.amount,
    description: state.description,
    occurred_at: state.occurred_at,
    stage: 'awaiting_confirmation',
    account_id: destination.account_id,
    wallet_id: destination.wallet_id,
    category_id: destination.category_id!,
    currency_code: account.currency_code,
    source_cop_rate: rate.rate_to_cop,
    source_cop_rate_date: rate.rate_date,
    source_cop_rate_source: rate.source,
  }
  const location = locationLabel(account, destination)
  const rateLine = account.currency_code === 'COP'
    ? ''
    : `Referencia COP: 1 ${account.currency_code} = ${rate.rate_to_cop.toLocaleString('es-CO', { maximumFractionDigits: 6 })} COP (${rate.source === 'manual' ? 'tasa manual' : 'referencia diaria'})\n`
  return {
    state: target,
    text: `🌿 PLAENC · REVISA TU GASTO\n\nMonto: ${formatAmount(state.amount, account.currency_code)}\nDescripción: ${state.description}\nDestino: ${location}\nCategoría: ${destination.category_name}\n${rateLine}Fecha: ${state.occurred_at}\n\n¿Lo confirmas?`,
    options: confirmationOptions,
  }
}

function ratePromptText(amount: number, description: string, currencyCode: string, location?: string, notice?: string) {
  const lead = location ? `«${location}» usa ${currencyCode}. ` : ''
  return `${notice ? `${notice}\n\n` : ''}${lead}Para guardar el gasto necesito una referencia en COP: ¿cuántos COP equivalen a 1 ${currencyCode}? Envía solo la tasa, por ejemplo: 4000.\n\nMonto: ${formatAmount(amount, currencyCode)}\nDescripción: ${description}`
}

function promptForRate(
  state: ParsedExpense,
  destination: ExpenseCaptureDestination,
  account: ExpenseCaptureAccount,
  notice?: string,
): ExpenseCaptureReply {
  return {
    state: {
      ...state,
      stage: 'awaiting_cop_rate',
      account_id: account.id,
      wallet_id: destination.wallet_id,
      category_id: destination.category_id!,
      currency_code: account.currency_code,
    },
    text: ratePromptText(state.amount, state.description, account.currency_code, locationLabel(account, destination), notice),
    options: cancelOption,
  }
}

function retryRatePrompt(state: Extract<ExpenseCaptureState, { stage: 'awaiting_cop_rate' }>, notice: string): ExpenseCaptureReply {
  return {
    state,
    text: ratePromptText(state.amount, state.description, state.currency_code, undefined, notice),
    options: cancelOption,
  }
}

export function parseCopRate(text: string): number | null {
  const compact = text.trim().replace(/^\$\s*/, '').replace(/\s+/g, ' ')
  if (!compact) return null
  const thousands = /^(\d{1,3}(?:\.\d{3})+)(?:,\d{1,6})?$/.exec(compact)
  const numeric = thousands
    ? Number(compact.replaceAll('.', '').replace(',', '.'))
    : /^\d{1,12}(?:[.,]\d{1,6})?$/.test(compact)
      ? Number(compact.replace(',', '.'))
      : NaN
  return Number.isFinite(numeric) && numeric > 0 && numeric <= 1_000_000_000 ? numeric : null
}

function review(
  state: ParsedExpense,
  destination: ExpenseCaptureDestination,
  account: ExpenseCaptureAccount,
  copRates?: ExpenseCaptureCopRates,
): ExpenseCaptureReply {
  if (account.currency_code === 'COP') {
    return finalReview(state, destination, account, { rate_to_cop: 1, rate_date: state.occurred_at, source: 'cop' })
  }
  const reference = copRates?.[account.currency_code]
  if (reference && Number.isFinite(reference.rate_to_cop) && reference.rate_to_cop > 0 && /^\d{4}-\d{2}-\d{2}$/.test(reference.rate_date)) {
    return finalReview(state, destination, account, {
      rate_to_cop: reference.rate_to_cop,
      rate_date: reference.rate_date,
      source: 'frankfurter_reference',
    })
  }
  return promptForRate(state, destination, account)
}

function chooseDestination(
  state: ParsedExpense,
  destination: ExpenseCaptureDestination | undefined,
  accounts: ExpenseCaptureAccount[],
  destinations: ExpenseCaptureDestination[],
  copRates?: ExpenseCaptureCopRates,
): ExpenseCaptureReply {
  if (!destination) {
    return withNotice(promptForAccounts(state, accounts), 'No pude validar ese destino. Elige nuevamente una cuenta.')
  }
  const account = accounts.find((item) => item.id === destination.account_id)
  if (!account) {
    return withNotice(promptForAccounts(state, accounts), 'No pude validar ese destino. Elige nuevamente una cuenta.')
  }
  const location = locationLabel(account, destination)
  const mismatch = (account.has_wallets && !destination.wallet_id) || (!account.has_wallets && destination.wallet_id)
  if (mismatch || !destinationEligible(destination)) {
    if (account.has_wallets && destination.wallet_id) {
      const reason = mismatch ? `El destino «${location}» no es válido para esa cuenta.` : ineligibilityMessage(destination, location)
      return promptForWallets(state, account.id, accounts, destinations, `No puedo usar ese bolsillo. ${reason} Elige otro bolsillo.`)
    }
    const reason = mismatch ? `El destino «${location}» no es válido para esa cuenta.` : ineligibilityMessage(destination, location)
    return withNotice(promptForAccounts(state, accounts), `No puedo usar esa cuenta. ${reason} Elige otra cuenta.`)
  }
  return review(state, destination, account, copRates)
}

function askDestination(
  state: ParsedExpense,
  accounts: ExpenseCaptureAccount[],
  destinations: ExpenseCaptureDestination[],
  suggestedKey?: string,
): ExpenseCaptureReply {
  const suggestion = suggestedKey && destinations.find((destination) => destinationKey(destination.account_id, destination.wallet_id) === suggestedKey && destinationEligible(destination))
  const account = suggestion && accounts.find((item) => item.id === suggestion.account_id)
  if (suggestion && account) {
    const location = locationLabel(account, suggestion)
    return {
      state: { ...state, stage: 'suggested_destination', destination_key: suggestedKey! },
      text: `Por tus registros anteriores, ¿quieres usar ${location} · ${suggestion.category_name}?`,
      options: [{ id: 'use_suggestion', label: 'Usar destino' }, { id: 'change_destination', label: 'Elegir otra cuenta' }, { id: 'cancel', label: 'Cancelar' }],
    }
  }
  return promptForAccounts(state, accounts)
}

export function startExpenseCapture(message: string, occurredAt: string): ExpenseCaptureReply {
  const parsed = parseExpenseMessage(message)
  if (!parsed.ok) {
    if (parsed.reason === 'unsupported_format') return { state: null, text: 'No pude leer el monto con seguridad. Escribe, por ejemplo: «Gasté 1800 en almuerzo». No registré nada.' }
    if (parsed.reason === 'missing_amount') return parsed.description ? { state: { stage: 'awaiting_amount', description: parsed.description, occurred_at: occurredAt }, text: `¿Cuánto pagaste por «${parsed.description}»?` } : { state: null, text: 'Dime el monto y la descripción, por ejemplo: «Gasté 1800 en almuerzo». No registré nada.' }
    return { state: { stage: 'awaiting_description', amount: parsed.amount, occurred_at: occurredAt }, text: `¿Qué pagaste con los ${formatAmount(parsed.amount)}?` }
  }
  return reviewDetails({ amount: parsed.amount, description: parsed.description, occurred_at: occurredAt })
}

export function advanceExpenseCapture(
  state: ExpenseCaptureState,
  action: ExpenseCaptureAction,
  accounts: ExpenseCaptureAccount[],
  destinations: ExpenseCaptureDestination[],
  suggestedKey?: string,
  copRates?: ExpenseCaptureCopRates,
): ExpenseCaptureReply {
  if (action.type === 'cancel') return { state: null, text: 'Listo, cancelé el borrador. No registré ningún movimiento.' }
  if (state.stage === 'awaiting_details_confirmation') {
    const parsed = { amount: state.amount, description: state.description, occurred_at: state.occurred_at }
    if (action.type === 'confirm_details') return askDestination(parsed, accounts, destinations, suggestedKey)
    if (action.type === 'edit_details') return correctionPrompt(state.occurred_at)
    if (action.type === 'text') return resumeDetails(state.occurred_at, action.text)
    return { state, text: 'Elige «Sí, es correcto», «Corregir» o «Cancelar».', options: detailsOptions }
  }
  if (state.stage === 'awaiting_correction') {
    if (action.type !== 'text') return correctionPrompt(state.occurred_at)
    return resumeDetails(state.occurred_at, action.text)
  }
  if (state.stage === 'awaiting_amount') {
    if (action.type !== 'text') return { state, text: `Dime el monto de «${state.description}».` }
    const parsed = parseExpenseMessage(action.text)
    if (!parsed.ok && parsed.reason === 'missing_description') return reviewDetails({ amount: parsed.amount, description: state.description, occurred_at: state.occurred_at })
    if (parsed.ok) return reviewDetails({ amount: parsed.amount, description: parsed.description, occurred_at: state.occurred_at })
    const amountMatch = action.text.trim().match(/^\$?\s*(\d+|\d{1,3}(?:\.\d{3})+)\s*(?:COP)?$/i)
    const amount = amountMatch ? Number(amountMatch[1].replaceAll('.', '')) : NaN
    if (Number.isSafeInteger(amount) && amount > 0) return reviewDetails({ amount, description: state.description, occurred_at: state.occurred_at })
    return { state, text: 'No pude leer ese monto. Envíalo como un número entero, por ejemplo 1800.' }
  }
  if (state.stage === 'awaiting_description') {
    if (action.type !== 'text' || !action.text.trim() || action.text.trim().length > 2000) return { state, text: 'Escribe una descripción breve para este gasto.' }
    return reviewDetails({ amount: state.amount, description: action.text.trim(), occurred_at: state.occurred_at })
  }
  if (state.stage === 'awaiting_destination') return promptForAccounts(state, accounts)
  if (state.stage === 'awaiting_account') {
    let accountId: string | undefined
    if (action.type === 'select_account') accountId = action.account_id
    else if (action.type === 'text') {
      const matches = accounts.filter((item) => matchesTypedAccount(item, action.text))
      if (matches.length === 1) accountId = matches[0].id
      else if (matches.length > 1) return withNotice(promptForAccounts(state, accounts), 'Hay varias cuentas con ese nombre. Elige una opción de la lista.')
    }
    if (!accountId) return promptForAccounts(state, accounts)
    const account = accounts.find((item) => item.id === accountId)
    if (!account) return withNotice(promptForAccounts(state, accounts), 'No pude validar esa cuenta. Elige nuevamente una cuenta.')
    if (account.has_wallets) return promptForWallets(state, account.id, accounts, destinations)
    return chooseDestination(state, destinations.find((item) => item.account_id === account.id && !item.wallet_id), accounts, destinations, copRates)
  }
  if (state.stage === 'awaiting_wallet') {
    let walletId: string | undefined
    if (action.type === 'select_wallet') walletId = action.wallet_id
    else if (action.type === 'text') {
      const typed = normalizeTypedChoice(action.text)
      const matches = destinations.filter((item) => item.account_id === state.account_id && item.wallet_id
        && normalizeTypedChoice(item.wallet_name ?? '') === typed)
      if (matches.length === 1) walletId = matches[0].wallet_id ?? undefined
    }
    if (!walletId) {
      return promptForWallets(state, state.account_id, accounts, destinations, 'Elige uno de los bolsillos disponibles para esta cuenta.')
    }
    return chooseDestination(state, destinations.find((item) => item.account_id === state.account_id && item.wallet_id === walletId), accounts, destinations, copRates)
  }
  if (state.stage === 'suggested_destination') {
    if (action.type === 'use_suggestion') return chooseDestination(state, destinations.find((item) => destinationKey(item.account_id, item.wallet_id) === state.destination_key), accounts, destinations, copRates)
    if (action.type === 'change_destination') return promptForAccounts(state, accounts)
    return { state, text: 'Elige «Usar destino», «Elegir otra cuenta» o «Cancelar».', options: [{ id: 'use_suggestion', label: 'Usar destino' }, { id: 'change_destination', label: 'Elegir otra cuenta' }, { id: 'cancel', label: 'Cancelar' }] }
  }
  if (state.stage === 'awaiting_cop_rate') {
    if (action.type === 'change_destination') return promptForAccounts(state, accounts)
    if (action.type !== 'text') return retryRatePrompt(state, 'Elige «Cancelar» o envía la tasa en COP como un número, por ejemplo: 4000.')
    const rate = parseCopRate(action.text)
    if (rate === null) return retryRatePrompt(state, 'No pude leer esa tasa. Envía solo un número positivo en COP, por ejemplo: 4000.')
    const account = accounts.find((item) => item.id === state.account_id)
    const destination = destinations.find((item) => item.account_id === state.account_id && item.wallet_id === state.wallet_id)
    if (!account || !destination || !destinationEligible(destination) || account.currency_code !== state.currency_code) {
      return withNotice(promptForAccounts(state, accounts), 'No pude validar ese destino. Elige nuevamente una cuenta.')
    }
    return finalReview({ amount: state.amount, description: state.description, occurred_at: state.occurred_at }, destination, account, {
      rate_to_cop: rate,
      rate_date: state.occurred_at,
      source: 'manual',
    })
  }
  if (state.stage === 'awaiting_confirmation') {
    if (action.type === 'confirm') {
      return {
        state,
        text: 'Estoy registrando el gasto confirmado.',
        confirmation: {
          occurred_at: state.occurred_at,
          amount: state.amount,
          description: state.description,
          account_id: state.account_id,
          wallet_id: state.wallet_id,
          category_id: state.category_id,
          currency_code: state.currency_code ?? 'COP',
          source_cop_rate: state.source_cop_rate ?? 1,
          source_cop_rate_date: state.source_cop_rate_date ?? state.occurred_at,
          source_cop_rate_source: state.source_cop_rate_source ?? 'cop',
        },
      }
    }
    if (action.type === 'change_destination') return promptForAccounts(state, accounts)
    if (action.type === 'edit_details') return correctionPrompt(state.occurred_at)
    return { state, text: 'Revisa los datos y elige «Confirmar», «Cambiar destino» o «Cancelar».', options: confirmationOptions }
  }
  return { state, text: 'Este borrador no se puede continuar. Inicia un nuevo mensaje para preparar otro gasto.' }
}

export function optionAction(optionId: string): ExpenseCaptureAction | null {
  if (optionId === 'confirm_details') return { type: 'confirm_details' }
  if (optionId === 'edit_details') return { type: 'edit_details' }
  if (optionId === 'confirm') return { type: 'confirm' }
  if (optionId === 'cancel') return { type: 'cancel' }
  if (optionId === 'change_destination') return { type: 'change_destination' }
  if (optionId === 'use_suggestion') return { type: 'use_suggestion' }
  if (optionId.startsWith('account:')) return { type: 'select_account', account_id: optionId.slice(8) }
  if (optionId.startsWith('wallet:')) return { type: 'select_wallet', wallet_id: optionId.slice(7) }
  return null
}

export function directAction(state: ExpenseCaptureState, text: string, optionIds: string[]): ExpenseCaptureAction {
  const normalized = text.trim().toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const concise = normalized.replace(/[.,;!?]/g, '').replace(/\s+/g, ' ').trim()
  if (concise === 'cancelar' || concise === 'cancel' || concise === 'salir') return { type: 'cancel' }
  const number = /^#?\s*(\d{1,2})[.)]?$/.exec(normalized.trim())
  if (number) {
    const optionId = optionIds[Number(number[1]) - 1]
    const action = optionId ? optionAction(optionId) : null
    if (action) return action
  }
  if (state.stage === 'awaiting_details_confirmation' && (concise === 'si' || concise.startsWith('si ') || ['correcto', 'confirmar', 'confirmo', 'esta bien', 'asi es', 'asi esta bien', 'dale'].includes(concise))) return { type: 'confirm_details' }
  if (state.stage === 'awaiting_details_confirmation' && (concise === 'no' || concise.startsWith('no ') || ['corregir', 'editar', 'cambiar', 'cambiar datos', 'incorrecto'].includes(concise))) return { type: 'edit_details' }
  if (state.stage === 'suggested_destination' && ['si', 'usar', 'usar destino'].includes(concise)) return { type: 'use_suggestion' }
  if (state.stage === 'suggested_destination' && ['no', 'cambiar', 'elegir otra cuenta'].includes(concise)) return { type: 'change_destination' }
  if (state.stage === 'awaiting_cop_rate' && ['cambiar', 'cambiar destino', 'elegir otra cuenta'].includes(concise)) return { type: 'change_destination' }
  if (state.stage === 'awaiting_confirmation' && ['si', 'confirmar', 'confirmo', 'registrar', 'guardar', 'ok', 'dale'].includes(concise)) return { type: 'confirm' }
  if (state.stage === 'awaiting_confirmation' && ['cambiar', 'cambiar destino'].includes(concise)) return { type: 'change_destination' }
  if (state.stage === 'awaiting_confirmation' && concise === 'no') return { type: 'cancel' }
  return { type: 'text', text }
}

export function startsExpense(text: string) { return /^(?:gast[eé]|pagu[eé]|compr[eé]|consum[ií])(?:\s|$)/i.test(text.trim()) }
export function hasExpenseIntent(text: string) { return startsExpense(text) || /^\$?\s*\d/.test(text.trim()) }
export function replyOptionIds(reply: ExpenseCaptureReply, previous: { state: ExpenseCaptureState; option_ids: string[] } | null, limit: number) {
  if (previous && reply.state === previous.state && !reply.options) return previous.option_ids
  return (reply.options ?? []).slice(0, limit).map((option) => option.id)
}
