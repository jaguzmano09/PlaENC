import { parseExpenseMessage } from './expense-message.ts'

export type ExpenseCaptureAccount = { id: string; name: string; has_wallets: boolean }
export type ExpenseCaptureDestination = {
  account_id: string
  wallet_id: string | null
  wallet_name: string | null
  category_id: string | null
  category_name: string | null
  budget_assigned: boolean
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
  | { stage: 'awaiting_confirmation'; amount: number; description: string; occurred_at: string; account_id: string; wallet_id: string | null; category_id: string }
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

export type ExpenseCaptureReply = {
  state: ExpenseCaptureState | null
  text: string
  options?: { id: string; label: string }[]
  confirmation?: { occurred_at: string; amount: number; description: string; account_id: string; wallet_id: string | null; category_id: string }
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

function reviewDetails(parsed: ParsedExpense): ExpenseCaptureReply {
  return {
    state: { stage: 'awaiting_details_confirmation', ...parsed },
    text: `Gasto: $${parsed.amount.toLocaleString('es-CO')} COP\nDescripción: ${parsed.description}\n\n¿Es correcto?`,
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
    return { state: { stage: 'awaiting_description', amount: parsed.amount, occurred_at: occurredAt }, text: `¿Qué pagaste con los $${parsed.amount.toLocaleString('es-CO')} COP?` }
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
    text: 'No encuentro cuentas activas en COP para registrar este gasto. Revísalas en PlaENC y vuelve a intentarlo.',
  }
  return {
    state: { ...state, stage: 'awaiting_account' },
    text: '¿Desde qué cuenta quieres registrar este gasto?',
    options: accounts.map((account) => ({ id: `account:${account.id}`, label: account.name })),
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
    return withNotice(promptForAccounts(state, accounts), `La cuenta «${account.name}» no tiene bolsillos activos para registrar gastos. Elige otra cuenta.`)
  }
  return {
    state: { ...state, stage: 'awaiting_wallet', account_id: account.id },
    text: `${notice ? `${notice}\n\n` : ''}¿En qué bolsillo de ${account.name}?`,
    options: wallets.map((wallet) => ({ id: `wallet:${wallet.wallet_id}`, label: wallet.wallet_name ?? 'Bolsillo' })),
  }
}

function ineligibilityMessage(destination: ExpenseCaptureDestination, location: string) {
  if (!destination.category_id || !destination.category_name) {
    return `«${location}» no tiene una categoría asignada. Registra primero un ingreso o una transferencia en ese destino.`
  }
  return `«${location}» tiene la categoría «${destination.category_name}», pero no tiene presupuesto asignado para este mes. Registra un ingreso o recibe una transferencia en ese destino.`
}

function review(state: ParsedExpense, destination: ExpenseCaptureDestination, account: ExpenseCaptureAccount): ExpenseCaptureReply {
  const target: ExpenseCaptureState = { amount: state.amount, description: state.description, occurred_at: state.occurred_at, stage: 'awaiting_confirmation', account_id: destination.account_id, wallet_id: destination.wallet_id, category_id: destination.category_id! }
  const location = destination.wallet_name ? `${account.name} / ${destination.wallet_name}` : account.name
  return {
    state: target,
    text: `Revisa este gasto:\nMonto: $${state.amount.toLocaleString('es-CO')} COP\nDescripción: ${state.description}\nDestino: ${location}\nCategoría: ${destination.category_name}\nFecha: ${state.occurred_at}\n\n¿Lo confirmas?`,
    options: [{ id: 'confirm', label: 'Confirmar' }, { id: 'change_destination', label: 'Cambiar destino' }, { id: 'cancel', label: 'Cancelar' }],
  }
}

function chooseDestination(
  state: ParsedExpense,
  destination: ExpenseCaptureDestination | undefined,
  accounts: ExpenseCaptureAccount[],
  destinations: ExpenseCaptureDestination[],
): ExpenseCaptureReply {
  if (!destination) {
    return withNotice(promptForAccounts(state, accounts), 'No pude validar ese destino. Elige nuevamente una cuenta.')
  }
  const account = accounts.find((item) => item.id === destination.account_id)
  if (!account) {
    return withNotice(promptForAccounts(state, accounts), 'No pude validar ese destino. Elige nuevamente una cuenta.')
  }
  const location = destination.wallet_name ? `${account.name} / ${destination.wallet_name}` : account.name
  const mismatch = (account.has_wallets && !destination.wallet_id) || (!account.has_wallets && destination.wallet_id)
  if (mismatch || !destinationEligible(destination)) {
    if (account.has_wallets && destination.wallet_id) {
      const reason = mismatch ? `El destino «${location}» no es válido para esa cuenta.` : ineligibilityMessage(destination, location)
      return promptForWallets(state, account.id, accounts, destinations, `No puedo usar ese bolsillo. ${reason} Elige otro bolsillo.`)
    }
    const reason = mismatch ? `El destino «${location}» no es válido para esa cuenta.` : ineligibilityMessage(destination, location)
    return withNotice(promptForAccounts(state, accounts), `No puedo usar esa cuenta. ${reason} Elige otra cuenta.`)
  }
  return review(state, destination, account)
}

function askDestination(state: ParsedExpense, accounts: ExpenseCaptureAccount[], destinations: ExpenseCaptureDestination[], suggestedKey?: string): ExpenseCaptureReply {
  const suggestion = suggestedKey && destinations.find((destination) => destinationKey(destination.account_id, destination.wallet_id) === suggestedKey && destinationEligible(destination))
  const account = suggestion && accounts.find((item) => item.id === suggestion.account_id)
  if (suggestion && account) {
    const location = suggestion.wallet_name ? `${account.name} / ${suggestion.wallet_name}` : account.name
    return { state: { ...state, stage: 'suggested_destination', destination_key: suggestedKey! }, text: `Por tus registros anteriores, ¿quieres usar ${location} · ${suggestion.category_name}?`, options: [{ id: 'use_suggestion', label: 'Usar destino' }, { id: 'change_destination', label: 'Elegir otra cuenta' }, { id: 'cancel', label: 'Cancelar' }] }
  }
  return promptForAccounts(state, accounts)
}

export function startExpenseCapture(message: string, occurredAt: string): ExpenseCaptureReply {
  const parsed = parseExpenseMessage(message)
  if (!parsed.ok) {
    if (parsed.reason === 'unsupported_format') return { state: null, text: 'No pude leer el monto con seguridad. Escribe, por ejemplo: «Gasté 1800 en almuerzo». No registré nada.' }
    if (parsed.reason === 'missing_amount') return parsed.description ? { state: { stage: 'awaiting_amount', description: parsed.description, occurred_at: occurredAt }, text: `¿Cuánto pagaste por «${parsed.description}»?` } : { state: null, text: 'Dime el monto y la descripción, por ejemplo: «Gasté 1800 en almuerzo». No registré nada.' }
    return { state: { stage: 'awaiting_description', amount: parsed.amount, occurred_at: occurredAt }, text: `¿Qué pagaste con los $${parsed.amount.toLocaleString('es-CO')} COP?` }
  }
  return reviewDetails({ amount: parsed.amount, description: parsed.description, occurred_at: occurredAt })
}

export function advanceExpenseCapture(state: ExpenseCaptureState, action: ExpenseCaptureAction, accounts: ExpenseCaptureAccount[], destinations: ExpenseCaptureDestination[], suggestedKey?: string): ExpenseCaptureReply {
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
    return { state, text: 'No pude leer ese monto. Envíalo como un número en COP, por ejemplo 1800.' }
  }
  if (state.stage === 'awaiting_description') {
    if (action.type !== 'text' || !action.text.trim() || action.text.trim().length > 2000) return { state, text: 'Escribe una descripción breve para este gasto.' }
    return reviewDetails({ amount: state.amount, description: action.text.trim(), occurred_at: state.occurred_at })
  }
  if (state.stage === 'awaiting_destination') return promptForAccounts(state, accounts)
  if (state.stage === 'awaiting_account') {
    if (action.type !== 'select_account') return promptForAccounts(state, accounts)
    const account = accounts.find((item) => item.id === action.account_id)
    if (!account) return withNotice(promptForAccounts(state, accounts), 'No pude validar esa cuenta. Elige nuevamente una cuenta.')
    if (account.has_wallets) return promptForWallets(state, account.id, accounts, destinations)
    return chooseDestination(state, destinations.find((item) => item.account_id === account.id && !item.wallet_id), accounts, destinations)
  }
  if (state.stage === 'awaiting_wallet') {
    if (action.type !== 'select_wallet') {
      return promptForWallets(state, state.account_id, accounts, destinations, 'Elige uno de los bolsillos disponibles para esta cuenta.')
    }
    return chooseDestination(state, destinations.find((item) => item.account_id === state.account_id && item.wallet_id === action.wallet_id), accounts, destinations)
  }
  if (state.stage === 'suggested_destination') {
    if (action.type === 'use_suggestion') return chooseDestination(state, destinations.find((item) => destinationKey(item.account_id, item.wallet_id) === state.destination_key), accounts, destinations)
    if (action.type === 'change_destination') return promptForAccounts(state, accounts)
    return { state, text: 'Elige «Usar destino», «Elegir otra cuenta» o «Cancelar».' }
  }
  if (state.stage === 'awaiting_confirmation') {
    if (action.type === 'confirm') return { state, text: 'Estoy registrando el gasto confirmado.', confirmation: { occurred_at: state.occurred_at, amount: state.amount, description: state.description, account_id: state.account_id, wallet_id: state.wallet_id, category_id: state.category_id } }
    if (action.type === 'change_destination') return promptForAccounts(state, accounts)
    return { state, text: 'Revisa los datos y elige «Confirmar», «Cambiar destino» o «Cancelar».' }
  }
  return { state, text: 'Este borrador no se puede continuar. Inicia un nuevo mensaje para preparar otro gasto.' }
}

export function directAction(state: ExpenseCaptureState, text: string, optionIds: string[]): ExpenseCaptureAction {
  const normalized = text.trim().toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const concise = normalized.replace(/[.,;!?]/g, '').replace(/\s+/g, ' ').trim()
  if (concise === 'cancelar' || concise === 'cancel' || concise === 'salir') return { type: 'cancel' }
  const number = /^(\d{1,2})$/.exec(normalized)
  if (number) {
    const option = optionIds[Number(number[1]) - 1]
    if (option === 'confirm_details') return { type: 'confirm_details' }
    if (option === 'edit_details') return { type: 'edit_details' }
    if (option === 'confirm') return { type: 'confirm' }
    if (option === 'cancel') return { type: 'cancel' }
    if (option === 'change_destination') return { type: 'change_destination' }
    if (option === 'use_suggestion') return { type: 'use_suggestion' }
    if (option?.startsWith('account:')) return { type: 'select_account', account_id: option.slice(8) }
    if (option?.startsWith('wallet:')) return { type: 'select_wallet', wallet_id: option.slice(7) }
  }
  if (state.stage === 'awaiting_details_confirmation' && (concise === 'si' || concise.startsWith('si ') || ['correcto', 'confirmar', 'confirmo', 'esta bien', 'asi es', 'asi esta bien'].includes(concise))) return { type: 'confirm_details' }
  if (state.stage === 'awaiting_details_confirmation' && (concise === 'no' || concise.startsWith('no ') || ['corregir', 'editar', 'cambiar', 'cambiar datos', 'incorrecto'].includes(concise))) return { type: 'edit_details' }
  if (state.stage === 'suggested_destination' && ['si', 'usar', 'usar destino'].includes(normalized)) return { type: 'use_suggestion' }
  if (state.stage === 'suggested_destination' && ['no', 'cambiar', 'elegir otra cuenta'].includes(normalized)) return { type: 'change_destination' }
  if (state.stage === 'awaiting_confirmation' && ['si', 'confirmar', 'confirmo', 'registrar'].includes(normalized)) return { type: 'confirm' }
  if (state.stage === 'awaiting_confirmation' && ['cambiar', 'cambiar destino'].includes(normalized)) return { type: 'change_destination' }
  if (state.stage === 'awaiting_confirmation' && normalized === 'no') return { type: 'cancel' }
  return { type: 'text', text }
}

export function startsExpense(text: string) { return /^(?:gast[eé]|pagu[eé]|compr[eé]|consum[ií])(?:\s|$)/i.test(text.trim()) }
export function hasExpenseIntent(text: string) { return startsExpense(text) || /^\$?\s*\d/.test(text.trim()) }
export function replyOptionIds(reply: ExpenseCaptureReply, previous: { state: ExpenseCaptureState; option_ids: string[] } | null, limit: number) {
  if (previous && reply.state === previous.state && !reply.options) return previous.option_ids
  return (reply.options ?? []).slice(0, limit).map((option) => option.id)
}
