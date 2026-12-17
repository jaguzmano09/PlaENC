import { strict as assert } from 'node:assert'
import { describe, test } from 'node:test'
import { parseExpenseMessage } from './expense-message.ts'
import { advanceExpenseCapture, directAction, optionAction, startExpenseCapture, type ExpenseCaptureAccount, type ExpenseCaptureDestination } from './conversation.ts'

const accounts: ExpenseCaptureAccount[] = [
  { id: 'account-dale', name: 'Dale', has_wallets: true, currency_code: 'COP' },
  { id: 'account-cash', name: 'Efectivo', has_wallets: false, currency_code: 'COP' },
  { id: 'account-airtm', name: 'Airtm', has_wallets: false, currency_code: 'USDC' },
]
const destinations: ExpenseCaptureDestination[] = [
  { account_id: 'account-dale', wallet_id: 'wallet-market', wallet_name: 'Mercado', category_id: 'category-market', category_name: 'Mercado', budget_assigned: true },
  { account_id: 'account-dale', wallet_id: 'wallet-savings', wallet_name: 'Ahorros', category_id: 'category-other', category_name: 'Otros', budget_assigned: false },
  { account_id: 'account-cash', wallet_id: null, wallet_name: null, category_id: 'category-other', category_name: 'Otros', budget_assigned: false },
  { account_id: 'account-airtm', wallet_id: null, wallet_name: null, category_id: 'category-other', category_name: 'Otros', budget_assigned: true },
]

describe('Telegram expense message parsing and review', () => {
  test('requires an explicit choice when typed account names are ambiguous', () => {
    const first = startExpenseCapture('1800 en almuerzo', '2026-12-14')
    const duplicates = [...accounts, { ...accounts[0], id: 'account-dale-2' }]
    const details = advanceExpenseCapture(first.state!, { type: 'confirm_details' }, duplicates, destinations)
    const choice = advanceExpenseCapture(details.state!, { type: 'text', text: 'Dale' }, duplicates, destinations)
    assert.equal(choice.state?.stage, 'awaiting_account')
    assert.match(choice.text, /varias cuentas/)
    assert.equal(choice.confirmation, undefined)
  })
  test('parses Colombian thousands separators and keeps the full description', () => {
    assert.deepEqual(parseExpenseMessage('Gasté $18.500 en pollo para el almuerzo'), { ok: true, amount: 18500, description: 'pollo para el almuerzo' })
  })

  test('asks for missing details without inventing a value', () => {
    assert.deepEqual(parseExpenseMessage('Gasté 18.500'), { ok: false, reason: 'missing_description', amount: 18500 })
    assert.deepEqual(parseExpenseMessage('pollo para el almuerzo'), { ok: false, reason: 'missing_amount', description: 'pollo para el almuerzo' })
  })

  test('treats a bare amount followed by a description as an expense and asks for immediate confirmation', () => {
    const first = startExpenseCapture('10000 en almuerzo', '2026-12-14')
    assert.equal(first.state?.stage, 'awaiting_details_confirmation')
    assert.equal(first.state?.amount, 10000)
    assert.equal(first.state?.description, 'almuerzo')
    assert.match(first.text, /Monto: 10\.000/)
    assert.match(first.text, /Descripción: almuerzo/)
    assert.match(first.text, /¿Es correcto\?/)
    assert.equal(first.confirmation, undefined)
  })

  test('completes missing amount or description before showing the summary', () => {
    const missingDescription = startExpenseCapture('Gasté 1800', '2026-12-14')
    assert.equal(missingDescription.state?.stage, 'awaiting_description')
    const withDescription = advanceExpenseCapture(missingDescription.state!, { type: 'text', text: 'almuerzo' }, accounts, destinations)
    assert.equal(withDescription.state?.stage, 'awaiting_details_confirmation')
    assert.equal(withDescription.state?.amount, 1800)

    const missingAmount = startExpenseCapture('almuerzo', '2026-12-14')
    assert.equal(missingAmount.state?.stage, 'awaiting_amount')
    const withAmount = advanceExpenseCapture(missingAmount.state!, { type: 'text', text: '1800' }, accounts, destinations)
    assert.equal(withAmount.state?.stage, 'awaiting_details_confirmation')
    assert.equal(withAmount.state?.description, 'almuerzo')
  })

  test('lets the member correct the details before choosing a destination', () => {
    const first = startExpenseCapture('10000 en almuerzo', '2026-12-14')
    const editAction = directAction(first.state!, 'no', first.options!.map((option) => option.id))
    assert.deepEqual(editAction, { type: 'edit_details' })
    const edit = advanceExpenseCapture(first.state!, editAction, accounts, destinations)
    assert.equal(edit.state?.stage, 'awaiting_correction')
    const corrected = advanceExpenseCapture(edit.state!, { type: 'text', text: '12000 en almuerzo ejecutivo' }, accounts, destinations)
    assert.equal(corrected.state?.stage, 'awaiting_details_confirmation')
    assert.equal(corrected.state?.amount, 12000)
    assert.equal(corrected.state?.description, 'almuerzo ejecutivo')
    const confirmed = advanceExpenseCapture(corrected.state!, { type: 'confirm_details' }, accounts, destinations)
    assert.equal(confirmed.state?.stage, 'awaiting_account')
  })

  test('lists every account and explains why an unfunded destination cannot be used', () => {
    const first = startExpenseCapture('Gasté 1800 en almuerzo', '2026-12-14')
    const details = advanceExpenseCapture(first.state!, { type: 'confirm_details' }, accounts, destinations)
    assert.equal(details.state?.stage, 'awaiting_account')
    assert.deepEqual(details.options?.map((item) => item.id), ['account:account-dale', 'account:account-cash', 'account:account-airtm'])
    assert.equal(details.options?.[2]?.label, 'Airtm (USDC)')

    const cash = advanceExpenseCapture(details.state!, { type: 'select_account', account_id: 'account-cash' }, accounts, destinations)
    assert.equal(cash.state?.stage, 'awaiting_account')
    assert.match(cash.text, /no tiene presupuesto asignado para este mes/)
    assert.deepEqual(cash.options?.map((item) => item.id), ['account:account-dale', 'account:account-cash', 'account:account-airtm'])
    assert.equal(cash.confirmation, undefined)
  })

  test('lists every wallet and keeps the draft when a wallet is not eligible', () => {
    const first = startExpenseCapture('Gasté 1800 en almuerzo', '2026-12-14')
    const details = advanceExpenseCapture(first.state!, { type: 'confirm_details' }, accounts, destinations)
    const account = advanceExpenseCapture(details.state!, { type: 'select_account', account_id: 'account-dale' }, accounts, destinations)
    assert.equal(account.state?.stage, 'awaiting_wallet')
    assert.deepEqual(account.options?.map((item) => item.id), ['wallet:wallet-market', 'wallet:wallet-savings'])

    const unfunded = advanceExpenseCapture(account.state!, { type: 'select_wallet', wallet_id: 'wallet-savings' }, accounts, destinations)
    assert.equal(unfunded.state?.stage, 'awaiting_wallet')
    assert.match(unfunded.text, /no tiene presupuesto asignado para este mes/)
    assert.deepEqual(unfunded.options?.map((item) => item.id), ['wallet:wallet-market', 'wallet:wallet-savings'])

    const wallet = advanceExpenseCapture(unfunded.state!, { type: 'select_wallet', wallet_id: 'wallet-market' }, accounts, destinations)
    assert.equal(wallet.state?.stage, 'awaiting_confirmation')
    assert.equal(wallet.confirmation, undefined)

    const confirmAction = directAction(wallet.state!, 'confirmar', wallet.options!.map((option) => option.id))
    const confirmed = advanceExpenseCapture(wallet.state!, confirmAction, accounts, destinations)
    assert.equal(confirmed.confirmation?.amount, 1800)
    assert.equal(confirmed.confirmation?.category_id, 'category-market')
    assert.equal(confirmed.confirmation?.currency_code, 'COP')
    assert.equal(confirmed.confirmation?.source_cop_rate, 1)
    assert.equal(confirmed.confirmation?.source_cop_rate_source, 'cop')
  })

  test('uses the daily COP reference rate for a foreign-currency account', () => {
    const first = startExpenseCapture('12 en café', '2026-12-14')
    const details = advanceExpenseCapture(first.state!, { type: 'confirm_details' }, accounts, destinations)
    const foreign = advanceExpenseCapture(details.state!, optionAction('account:account-airtm')!, accounts, destinations, undefined, {
      USDC: { rate_to_cop: 3506.5, rate_date: '2026-12-15' },
    })
    assert.equal(foreign.state?.stage, 'awaiting_confirmation')
    assert.match(foreign.text, /12 USDC/)
    assert.match(foreign.text, /Referencia COP: 1 USDC = 3\.506,5 COP \(referencia diaria\)/)
    const confirmed = advanceExpenseCapture(foreign.state!, optionAction('confirm')!, accounts, destinations)
    assert.equal(confirmed.confirmation?.source_cop_rate, 3506.5)
    assert.equal(confirmed.confirmation?.source_cop_rate_date, '2026-12-15')
    assert.equal(confirmed.confirmation?.source_cop_rate_source, 'frankfurter_reference')
  })

  test('asks for a manual COP rate when no daily reference is available', () => {
    const first = startExpenseCapture('12 en café', '2026-12-14')
    const details = advanceExpenseCapture(first.state!, { type: 'confirm_details' }, accounts, destinations)
    const foreign = advanceExpenseCapture(details.state!, optionAction('account:account-airtm')!, accounts, destinations)
    assert.equal(foreign.state?.stage, 'awaiting_cop_rate')
    const invalid = advanceExpenseCapture(foreign.state!, { type: 'text', text: 'no sé' }, accounts, destinations)
    assert.equal(invalid.state?.stage, 'awaiting_cop_rate')
    assert.match(invalid.text, /No pude leer esa tasa/)
    const withRate = advanceExpenseCapture(foreign.state!, { type: 'text', text: '3.900' }, accounts, destinations)
    assert.equal(withRate.state?.stage, 'awaiting_confirmation')
    assert.match(withRate.text, /3\.900 COP \(tasa manual\)/)
    const confirmed = advanceExpenseCapture(withRate.state!, optionAction('confirm')!, accounts, destinations)
    assert.equal(confirmed.confirmation?.source_cop_rate, 3900)
    assert.equal(confirmed.confirmation?.source_cop_rate_source, 'manual')
    assert.equal(confirmed.confirmation?.source_cop_rate_date, '2026-12-14')
  })

  test('maps inline button option ids to conversation actions', () => {
    assert.deepEqual(optionAction('confirm_details'), { type: 'confirm_details' })
    assert.deepEqual(optionAction('account:account-airtm'), { type: 'select_account', account_id: 'account-airtm' })
    assert.deepEqual(optionAction('wallet:wallet-market'), { type: 'select_wallet', wallet_id: 'wallet-market' })
    assert.equal(optionAction('unknown'), null)
  })

  test('cancel clears the draft without producing a confirmation', () => {
    const first = startExpenseCapture('Gasté 1800 en almuerzo', '2026-12-14')
    const canceled = advanceExpenseCapture(first.state!, { type: 'cancel' }, accounts, destinations)
    assert.equal(canceled.state, null)
    assert.equal(canceled.confirmation, undefined)
  })
})
