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

function accountChoices(accounts: ExpenseCaptureAccount[], destinations: ExpenseCaptureDestination[]) {
  const eligibleAccountIds = new Set(destinations.filter(destinationEligible).map((destination) => destination.account_id))
  return accounts.filter((account) => eligibleAccountIds.has(account.id))
}

function promptForAccounts(state: Extract<ExpenseCaptureState, { stage: 'awaiting_account' }>, accounts: ExpenseCaptureAccount[], destinations: ExpenseCaptureDestination[]): ExpenseCaptureReply {
  const choices = accountChoices(accounts, destinations)
  if (!choices.length) {
    return {
      state: { ...state, stage: 'blocked', reason: 'no_eligible_destination' },
      text: 'No encuentro una cuenta o bolsillo con categoría y presupuesto para registrar este gasto. Revísalos en PlaENC y vuelve a intentarlo.',
    }
  }
  return {
    state,
    text: '¿Desde qué cuenta quieres registrar este gasto?',
    options: choices.map((account) => ({ id: `account:${account.id}`, label: account.name })),
  }
}

function review(state: ParsedExpense, destination: ExpenseCaptureDestination, account: ExpenseCaptureAccount): ExpenseCaptureReply {
  const target: ExpenseCaptureState = {
    amount: state.amount, description: state.description, occurred_at: state.occurred_at,
    stage: 'awaiting_confirmation',
    account_id: destination.account_id,
    wallet_id: destination.wallet_id,
    category_id: destination.category_id!,
  }
  const location = destination.wallet_name ? `${account.name} / ${destination.wallet_name}` : account.name
  return {
    state: target,
    text: `Revisa este gasto:\n${state.description} · $${state.amount.toLocaleString('es-CO')} COP\n${location} · ${destination.category_name}\nFecha: ${state.occurred_at}\n\n¿Lo confirmas?`,
    options: [
      { id: 'confirm', label: 'Confirmar' },
      { id: 'change_destination', label: 'Cambiar destino' },
      { id: 'cancel', label: 'Cancelar' },
    ],
  }
}

function chooseDestination(
  state: ParsedExpense,
  destination: ExpenseCaptureDestination | undefined,
  accounts: ExpenseCaptureAccount[],
): ExpenseCaptureReply {
  if (!destination || !destinationEligible(destination)) {
    return {
      state: { ...state, stage: 'blocked', reason: 'destination_not_eligible' },
      text: 'Ese destino ya no tiene una categoría y presupuesto válidos para este período. No registré el gasto; revisa la configuración en PlaENC.',
    }
  }
  const account = accounts.find((item) => item.id === destination.account_id)
  if (!account || (account.has_wallets && !destination.wallet_id) || (!account.has_wallets && destination.wallet_id)) {
    return { state: { ...state, stage: 'awaiting_account' }, text: 'No pude validar ese destino. Elige nuevamente una cuenta.' }
  }
  return review(state, destination, account)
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
    const location = suggestion.wallet_name ? `${account.name} / ${suggestion.wallet_name}` : account.name
    return {
      state: { ...state, stage: 'suggested_destination', destination_key: suggestedKey! },
      text: `Por tus registros anteriores, ¿quieres usar ${location} · ${suggestion.category_name}?`,
      options: [
        { id: 'use_suggestion', label: 'Usar destino' },
        { id: 'change_destination', label: 'Elegir otra cuenta' },
        { id: 'cancel', label: 'Cancelar' },
      ],
    }
  }
  return promptForAccounts({ ...state, stage: 'awaiting_account' }, accounts, destinations)
}

export function startExpenseCapture(
  message: string,
  occurredAt: string,
  accounts: ExpenseCaptureAccount[],
  destinations: ExpenseCaptureDestination[],
  suggestedKey?: string,
): ExpenseCaptureReply {
  const parsed = parseExpenseMessage(message)
  if (!parsed.ok) {
    if (parsed.reason === 'unsupported_format') {
      return { state: null, text: 'No pude leer el monto con seguridad. Escribe, por ejemplo: «Gasté 1800 en almuerzo». No registré nada.' }
    }
    if (parsed.reason === 'missing_amount') {
      return parsed.description
        ? { state: { stage: 'awaiting_amount', description: parsed.description, occurred_at: occurredAt }, text: `¿Cuánto pagaste por «${parsed.description}»?` }
        : { state: null, text: 'Dime el monto y la descripción, por ejemplo: «Gasté 1800 en almuerzo». No registré nada.' }
    }
    return { state: { stage: 'awaiting_description', amount: parsed.amount, occurred_at: occurredAt }, text: `¿Qué pagaste con los $${parsed.amount.toLocaleString('es-CO')} COP?` }
  }
  return askDestination({ amount: parsed.amount, description: parsed.description, occurred_at: occurredAt }, accounts, destinations, suggestedKey)
}

export function advanceExpenseCapture(
  state: ExpenseCaptureState,
  action: ExpenseCaptureAction,
  accounts: ExpenseCaptureAccount[],
  destinations: ExpenseCaptureDestination[],
  suggestedKey?: string,
): ExpenseCaptureReply {
  if (action.type === 'cancel') return { state: null, text: 'Listo, cancelé el borrador. No registré ningún movimiento.' }

  if (state.stage === 'awaiting_amount') {
    if (action.type !== 'text') return { state, text: `Dime el monto de «${state.description}».` }
    const parsed = parseExpenseMessage(action.text)
    if (!parsed.ok && parsed.reason === 'missing_description') return askDestination({ amount: parsed.amount, description: state.description, occurred_at: state.occurred_at }, accounts, destinations, suggestedKey)
    if (parsed.ok) return askDestination({ amount: parsed.amount, description: parsed.description, occurred_at: state.occurred_at }, accounts, destinations, suggestedKey)
    const amountMatch = action.text.trim().match(/^\$?\s*(\d+|\d{1,3}(?:\.\d{3})+)\s*(?:COP)?$/i)
    const amount = amountMatch ? Number(amountMatch[1].replaceAll('.', '')) : NaN
    if (Number.isSafeInteger(amount) && amount > 0) return askDestination({ amount, description: state.description, occurred_at: state.occurred_at }, accounts, destinations, suggestedKey)
    return { state, text: 'No pude leer ese monto. Envíalo como un número en COP, por ejemplo 1800.' }
  }

  if (state.stage === 'awaiting_description') {
    if (action.type !== 'text' || !action.text.trim() || action.text.trim().length > 2000) return { state, text: 'Escribe una descripción breve para este gasto.' }
    return askDestination({ amount: state.amount, description: action.text.trim(), occurred_at: state.occurred_at }, accounts, destinations, suggestedKey)
  }

  if (state.stage === 'awaiting_destination') return promptForAccounts({ ...state, stage: 'awaiting_account' }, accounts, destinations)
  if (state.stage === 'awaiting_account') {
    if (action.type !== 'select_account') return promptForAccounts(state, accounts, destinations)
    const account = accountChoices(accounts, destinations).find((item) => item.id === action.account_id)
    if (!account) return promptForAccounts(state, accounts, destinations)
    if (account.has_wallets) {
      const wallets = destinations.filter((item) => item.account_id === account.id && item.wallet_id && destinationEligible(item))
      if (!wallets.length) return { state: { ...state, stage: 'blocked', reason: 'no_eligible_destination' }, text: 'Esta cuenta no tiene bolsillos con categoría y presupuesto para este período. Revísalos en PlaENC; no registré el gasto.' }
      return { state: { ...state, stage: 'awaiting_wallet', account_id: account.id }, text: `¿En qué bolsillo de ${account.name}?`, options: wallets.map((wallet) => ({ id: `wallet:${wallet.wallet_id}`, label: wallet.wallet_name ?? 'Bolsillo' })) }
    }
    return chooseDestination(state, destinations.find((item) => item.account_id === account.id && !item.wallet_id), accounts)
  }

  if (state.stage === 'awaiting_wallet') {
    if (action.type !== 'select_wallet') return { state, text: 'Elige uno de los bolsillos disponibles para esta cuenta.' }
    const destination = destinations.find((item) => item.account_id === state.account_id && item.wallet_id === action.wallet_id)
    return chooseDestination(state, destination, accounts)
  }

  if (state.stage === 'suggested_destination') {
    if (action.type === 'use_suggestion') return chooseDestination(state, destinations.find((item) => destinationKey(item.account_id, item.wallet_id) === state.destination_key), accounts)
    if (action.type === 'change_destination') return promptForAccounts({ amount: state.amount, description: state.description, occurred_at: state.occurred_at, stage: 'awaiting_account' }, accounts, destinations)
    return { state, text: 'Elige «Usar destino», «Elegir otra cuenta» o «Cancelar».' }
  }

  if (state.stage === 'awaiting_confirmation') {
    if (action.type === 'confirm') return {
      state,
      text: 'Estoy registrando el gasto confirmado.',
      confirmation: { occurred_at: state.occurred_at, amount: state.amount, description: state.description, account_id: state.account_id, wallet_id: state.wallet_id, category_id: state.category_id },
    }
    if (action.type === 'change_destination') return promptForAccounts({ amount: state.amount, description: state.description, occurred_at: state.occurred_at, stage: 'awaiting_account' }, accounts, destinations)
    return { state, text: 'Revisa los datos y elige «Confirmar», «Cambiar destino» o «Cancelar».' }
  }

  return { state, text: 'Este borrador no se puede continuar. Inicia un nuevo mensaje para preparar otro gasto.' }
}

export function directAction(state: ExpenseCaptureState, text: string, optionIds: string[]): ExpenseCaptureAction {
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

export function startsExpense(text: string) {
  return /^(?:gast[eé]|pagu[eé]|compr[eé]|consum[ií])(?:\s|$)/i.test(text.trim())
}

export function hasExpenseIntent(text: string) {
  return startsExpense(text) || /^\$?\s*\d/.test(text.trim())
}

export function replyOptionIds(reply: ExpenseCaptureReply, previous: { state: ExpenseCaptureState; option_ids: string[] } | null, limit: number) {
  if (previous && reply.state === previous.state && !reply.options) return previous.option_ids
  return (reply.options ?? []).slice(0, limit).map(option => option.id)
}
