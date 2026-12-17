import { parseIncomeMessage } from './income-message.ts'
import { parseCopRate } from '../expense-capture/conversation.ts'
import { createHash } from 'node:crypto'
import type { ExpenseCaptureAccount, ExpenseCaptureCopRates, ExpenseCaptureDestination } from '../expense-capture/conversation.ts'

export type IncomeCategory = { id: string; name: string }
export type IncomeState = {
  stage: 'consent' | 'input' | 'details' | 'account' | 'wallet' | 'category' | 'rate' | 'confirmation'
  occurred_at: string
  amount?: number
  description?: string
  account_id?: string
  wallet_id?: string | null
  category_id?: string
  currency_code?: string
  source_cop_rate?: number
  source_cop_rate_date?: string
  source_cop_rate_source?: 'cop' | 'manual' | 'frankfurter_reference'
}
type Option = { id: string; label: string }
export type IncomeReply = { state: IncomeState | null; text: string; options?: Option[]; confirm?: true }
export type IncomeContext = { accounts: ExpenseCaptureAccount[]; destinations: ExpenseCaptureDestination[]; categories: IncomeCategory[]; rates: ExpenseCaptureCopRates }

export function incomeConfirmationOption(submissionId: string, state: IncomeState) {
  const fingerprint = createHash('sha256').update(JSON.stringify([state.occurred_at, state.amount, state.description, state.account_id, state.wallet_id, state.category_id, state.currency_code, state.source_cop_rate, state.source_cop_rate_date, state.source_cop_rate_source])).digest('hex').slice(0, 10)
  return `income:confirm:${submissionId}:${fingerprint}`
}
export function normalizeIncomeOption(option: string, submissionId: string, state: IncomeState) {
  return option === incomeConfirmationOption(submissionId, state) ? 'income:confirm' : option
}

const cancel: Option = { id: 'income:cancel', label: 'Cancelar' }
const money = (value: number) => value.toLocaleString('es-CO', { maximumFractionDigits: 2 })
export const startIncome = (today: string, authorized = false): IncomeReply => authorized
  ? { state: { stage: 'input', occurred_at: today }, text: 'NUEVO INGRESO\n\nEnvíame el monto y la descripción. Por ejemplo: «Recibí 500.000 por salario». Usa coma para decimales: 12,50.', options: [cancel] }
  : { state: { stage: 'consent', occurred_at: today }, text: 'REGISTRAR INGRESOS POR TELEGRAM\n\n¿Autorizas a PlaENC a procesar los ingresos que envíes en este chat para preparar y confirmar tus movimientos? Telegram almacena los mensajes en la nube y sus chats con bots no tienen cifrado de extremo a extremo. Puedes revocar esta autorización desvinculando Telegram. Consulta https://plaenc.vercel.app/privacidad\n\nSi ya escribiste un ingreso, vuelve a enviarlo después de aceptar.', options: [{ id: 'income:allow', label: 'Acepto y continuar' }, cancel] }

function details(state: IncomeState, input: string): IncomeReply {
  const parsed = parseIncomeMessage(input)
  if (!parsed.ok) return { state, text: parsed.reason === 'missing_description' ? 'Falta la descripción. Envíame el monto y el motivo, por ejemplo: «500.000 por salario».' : 'No pude leer el ingreso. Escribe monto y descripción; para decimales usa coma, por ejemplo: «12,50 por trabajo».', options: [cancel] }
  return { state: { stage: 'details', occurred_at: state.occurred_at, amount: parsed.amount, description: parsed.description }, text: `NUEVO INGRESO\n\nMonto: ${money(parsed.amount)}\nDescripción: ${parsed.description}\n\n¿Son correctos?`, options: [{ id: 'income:details', label: 'Sí, continuar' }, { id: 'income:edit', label: 'Corregir' }, cancel] }
}

function chooseAccount(state: IncomeState, context: IncomeContext): IncomeReply {
  return { state: { ...state, stage: 'account', account_id: undefined, wallet_id: undefined, category_id: undefined }, text: context.accounts.length ? '¿En qué cuenta recibiste el dinero?' : 'No hay cuentas activas. Crea una cuenta en PlaENC y vuelve a intentarlo.', options: [...context.accounts.map((account) => ({ id: `income:account:${account.id}`, label: `${account.name} · ${account.currency_code}` })), cancel] }
}

function finishLocation(state: IncomeState, destination: ExpenseCaptureDestination, context: IncomeContext): IncomeReply {
  const account = context.accounts.find((item) => item.id === destination.account_id)
  if (!account) return chooseAccount(state, context)
  const next = { ...state, account_id: account.id, wallet_id: destination.wallet_id, currency_code: account.currency_code }
  if (!destination.category_id) return { state: { ...next, stage: 'category' }, text: context.categories.length ? 'Este destino no tiene categoría asignada. Elige la categoría para el ingreso; quedará asignada al confirmar.' : 'Este destino aún no tiene categoría y no tienes categorías activas. Crea una categoría en PlaENC, cancela este borrador y empieza de nuevo.', options: [...context.categories.map((category) => ({ id: `income:category:${category.id}`, label: category.name })), cancel] }
  return reviewRate({ ...next, category_id: destination.category_id }, context)
}

function reviewRate(state: IncomeState, context: IncomeContext): IncomeReply {
  const code = state.currency_code!
  const rate = code === 'COP' ? { rate_to_cop: 1, rate_date: state.occurred_at } : context.rates[code]
  if (!rate || !Number.isFinite(rate.rate_to_cop) || rate.rate_to_cop <= 0) return { state: { ...state, stage: 'rate' }, text: `¿Cuántos COP equivalen a 1 ${code}? Envía la tasa con coma para decimales, por ejemplo: 4.000,50.`, options: [cancel] }
  return review({ ...state, source_cop_rate: rate.rate_to_cop, source_cop_rate_date: rate.rate_date, source_cop_rate_source: code === 'COP' ? 'cop' : 'frankfurter_reference' }, context)
}

function review(state: IncomeState, context: IncomeContext): IncomeReply {
  const account = context.accounts.find((item) => item.id === state.account_id)
  const destination = context.destinations.find((item) => item.account_id === state.account_id && item.wallet_id === (state.wallet_id ?? null))
  const category = context.categories.find((item) => item.id === state.category_id)
  if (account && destination && !category) return { ...chooseAccount(state, context), text: 'La categoría asignada no está activa o ya no está disponible. Revísala en PlaENC o elige otro destino.' }
  if (!account || !destination || !category || (destination.category_id && destination.category_id !== category.id)) return chooseAccount(state, context)
  const rate = account.currency_code === 'COP' ? '' : `\nReferencia: 1 ${account.currency_code} = ${state.source_cop_rate!.toLocaleString('es-CO', { maximumFractionDigits: 6 })} COP (${state.source_cop_rate_source === 'manual' ? 'tasa manual' : 'referencia diaria'} · ${state.source_cop_rate_date})`
  return { state: { ...state, stage: 'confirmation' }, text: `REVISA TU INGRESO\n\nMonto: ${money(state.amount!)} ${account.currency_code}\nDescripción: ${state.description}\nDestino: ${account.name}${destination.wallet_name ? ` / ${destination.wallet_name}` : ''}\nCategoría: ${category.name}${rate}\nFecha: ${state.occurred_at}\n\n¿Lo confirmas?`, options: [{ id: 'income:confirm', label: 'Confirmar ingreso' }, { id: 'income:change', label: 'Cambiar destino' }, cancel] }
}

export function advanceIncome(state: IncomeState, input: string, context: IncomeContext): IncomeReply {
  if (input === 'income:cancel' || /^cancelar$/i.test(input.trim())) return { state: null, text: 'Borrador cancelado. No registré el ingreso.' }
  if (state.stage === 'consent' && input === 'income:allow') return startIncome(state.occurred_at, true)
  if (state.stage === 'consent') return startIncome(state.occurred_at)
  if (state.stage === 'input') return details(state, input)
  if (input === 'income:edit' && state.stage === 'details') return startIncome(state.occurred_at, true)
  if (input === 'income:details' && state.stage === 'details') return chooseAccount(state, context)
  if (input === 'income:change' && state.stage === 'confirmation') return chooseAccount(state, context)
  if (state.stage === 'account' && input.startsWith('income:account:')) {
    const account = context.accounts.find((item) => item.id === input.slice('income:account:'.length))
    if (!account) return chooseAccount(state, context)
    const destinations = context.destinations.filter((item) => item.account_id === account.id)
    if (account.has_wallets) {
      const wallets = destinations.filter((item) => item.wallet_id)
      if (!wallets.length) return { ...chooseAccount(state, context), text: `«${account.name}» no tiene bolsillos activos. Elige otra cuenta o crea un bolsillo en PlaENC.` }
      return { state: { ...state, stage: 'wallet', account_id: account.id }, text: `Cuenta: ${account.name}\n\n¿En qué bolsillo recibiste el dinero?`, options: [...wallets.map((item) => ({ id: `income:wallet:${item.wallet_id}`, label: item.wallet_name ?? 'Bolsillo' })), cancel] }
    }
    const destination = destinations.find((item) => !item.wallet_id)
    return destination ? finishLocation(state, destination, context) : chooseAccount(state, context)
  }
  if (state.stage === 'wallet' && input.startsWith('income:wallet:')) {
    const destination = context.destinations.find((item) => item.account_id === state.account_id && item.wallet_id === input.slice('income:wallet:'.length))
    return destination ? finishLocation(state, destination, context) : chooseAccount(state, context)
  }
  if (state.stage === 'category' && input.startsWith('income:category:')) {
    const id = input.slice('income:category:'.length)
    const destination = context.destinations.find((item) => item.account_id === state.account_id && item.wallet_id === (state.wallet_id ?? null))
    if (!destination || !context.categories.some((item) => item.id === id) || (destination.category_id && destination.category_id !== id)) return chooseAccount(state, context)
    return reviewRate({ ...state, category_id: id }, context)
  }
  if (state.stage === 'rate') {
    const rate = parseCopRate(input)
    if (rate === null) return { state, text: 'No pude leer la tasa. Envía un número positivo, por ejemplo: 4.000,50.', options: [cancel] }
    return review({ ...state, source_cop_rate: rate, source_cop_rate_date: state.occurred_at, source_cop_rate_source: 'manual' }, context)
  }
  if (state.stage === 'confirmation' && input === 'income:confirm') return { state, text: 'Procesando tu confirmación.', confirm: true }
  return { state, text: 'Continúa con las opciones del mensaje anterior o escribe «cancelar».', options: [cancel] }
}
