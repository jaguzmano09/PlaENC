'use client'

import { useEffect, useMemo, useState } from 'react'
import { formatYearMonth } from '@/lib/date-utils'
import { updateTransaction, deleteTransaction, refreshExpenseLocationStatuses } from '@/lib/actions/transactions'
import type { ExpenseLocationStatusWithYield } from '@/lib/data/expense-location-status'
import { getTransferLocationError } from '@/lib/finance/transfer'
import { effectiveExchangeRate, formatExchangeRate, formatMoney } from '@/lib/finance/currency'
import { CopReferenceRateField } from '@/components/transactions/CopReferenceRateField'
import { useCopReferenceRates } from '@/lib/finance/use-cop-reference-rates'
import type { CopReferenceRates } from '@/lib/finance/exchange-rates'

const TYPES = ['Gasto', 'Ingreso', 'Transferencia', 'Inversion'] as const

const inputClass = 'input mt-1 w-full'

type Category = { id: string; name: string }
type Account = { id: string; name: string; category_id: string | null; has_wallets: boolean; currency_code: string }
type Wallet = { id: string; name: string; account_id: string; category_id: string | null }
type Transaction = {
  id: string
  occurred_at: string
  type: string
  savings_operation: string | null
  category_id: string | null
  account_id: string
  wallet_id: string | null
  destination_account_id: string | null
  destination_wallet_id: string | null
  destination_category_id: string | null
  description: string | null
  amount: number
  destination_amount: number | null
  source_cop_rate: number | null
  source_cop_rate_date: string | null
  source_cop_rate_source: string | null
  destination_cop_rate: number | null
  destination_cop_rate_date: string | null
  destination_cop_rate_source: string | null
  is_necessary: boolean | null
  source: string
  status: string
}

export function EditTransaccionForm({
  transaction, categories, accounts, wallets, error, initialPeriodMonth, locationStatuses: initialLocationStatuses, initialCopRates,
}: {
  transaction: Transaction
  categories: Category[]
  accounts: Account[]
  wallets: Wallet[]
  error?: string
  initialPeriodMonth: string
  locationStatuses: ExpenseLocationStatusWithYield[]
  initialCopRates: CopReferenceRates
}) {
  const [occurredAt, setOccurredAt] = useState(transaction.occurred_at.slice(0, 10))
  const [accountId, setAccountId] = useState(transaction.account_id)
  const [walletId, setWalletId] = useState(transaction.wallet_id ?? '')
  const [categoryId, setCategoryId] = useState(transaction.category_id ?? '')
  const [type, setType] = useState(transaction.type)
  const [destinationAccountId, setDestinationAccountId] = useState(transaction.destination_account_id ?? '')
  const [destinationWalletId, setDestinationWalletId] = useState(transaction.destination_wallet_id ?? '')
  const [destinationCategoryChoice, setDestinationCategoryChoice] = useState(transaction.destination_category_id ?? '')
  const [amount, setAmount] = useState(String(transaction.amount))
  const [destinationAmount, setDestinationAmount] = useState(transaction.destination_amount === null ? '' : String(transaction.destination_amount))
  const sourceCurrency = accounts.find((account) => account.id === accountId)?.currency_code ?? 'COP'
  const destinationCurrency = accounts.find((account) => account.id === destinationAccountId)?.currency_code ?? 'COP'
  const copRateCurrencies = type === 'Transferencia' ? [sourceCurrency, destinationCurrency] : [sourceCurrency]
  const { rates: copRates, referenceRates, update: updateCopRate, reset: resetCopRate } = useCopReferenceRates(copRateCurrencies, occurredAt, initialCopRates)
  const sourceCopRate = copRates[sourceCurrency] ?? (transaction.source_cop_rate ? { value: String(transaction.source_cop_rate), date: transaction.source_cop_rate_date ?? occurredAt, source: (transaction.source_cop_rate_source ?? 'manual') as 'manual' | 'frankfurter_reference' | 'cop' } : undefined)
  const destinationCopRate = copRates[destinationCurrency] ?? (transaction.destination_cop_rate ? { value: String(transaction.destination_cop_rate), date: transaction.destination_cop_rate_date ?? occurredAt, source: (transaction.destination_cop_rate_source ?? 'manual') as 'manual' | 'frankfurter_reference' | 'cop' } : undefined)
  const [locationStatuses, setLocationStatuses] = useState(initialLocationStatuses)
  const [statusPeriodMonth, setStatusPeriodMonth] = useState(initialPeriodMonth)
  const [isLoadingStatuses, setIsLoadingStatuses] = useState(false)
  const [statusLoadFailed, setStatusLoadFailed] = useState(false)
  const occurredPeriodMonth = occurredAt ? `${occurredAt.slice(0, 7)}-01` : ''

  useEffect(() => {
    if (!occurredPeriodMonth || occurredPeriodMonth === statusPeriodMonth) return
    let active = true
    setIsLoadingStatuses(true)
    setStatusLoadFailed(false)
    refreshExpenseLocationStatuses(occurredPeriodMonth)
      .then((statuses) => {
        if (!active) return
        setLocationStatuses(statuses)
        setStatusPeriodMonth(occurredPeriodMonth)
      })
      .catch(() => {
        if (active) setStatusLoadFailed(true)
      })
      .finally(() => {
        if (active) setIsLoadingStatuses(false)
      })
    return () => { active = false }
  }, [occurredPeriodMonth, statusPeriodMonth])

  const statusByTarget = useMemo(
    () => new Map(locationStatuses.map((status) => [`${status.location_type}:${status.location_id}`, status])),
    [locationStatuses],
  )
  const selectedAccount = accounts.find((a) => a.id === accountId)
  const walletsForAccount = useMemo(
    () => wallets.filter((w) => w.account_id === accountId),
    [wallets, accountId]
  )
  const destinationAccount = accounts.find((account) => account.id === destinationAccountId)
  const isCurrencyConversion = type === 'Transferencia' && sourceCurrency !== destinationCurrency
  const exchangeRate = isCurrencyConversion ? effectiveExchangeRate(Number(amount), Number(destinationAmount)) : null
  const destinationWallets = useMemo(
    () => wallets.filter((wallet) => wallet.account_id === destinationAccountId),
    [wallets, destinationAccountId]
  )
  const sourceWallet = wallets.find((wallet) => wallet.id === walletId && wallet.account_id === accountId)
  const destinationWallet = wallets.find((wallet) => wallet.id === destinationWalletId && wallet.account_id === destinationAccountId)
  const selectedLocationStatus = sourceWallet
    ? statusByTarget.get(`wallet:${sourceWallet.id}`)
    : selectedAccount?.has_wallets ? undefined : statusByTarget.get(`account:${accountId}`)
  const selectedDestinationLocationStatus = destinationWallet
    ? statusByTarget.get(`wallet:${destinationWallet.id}`)
    : destinationAccount?.has_wallets ? undefined : statusByTarget.get(`account:${destinationAccountId}`)
  const sourceCategoryId = sourceWallet
    ? selectedLocationStatus ? selectedLocationStatus.category_id ?? '' : sourceWallet.category_id ?? ''
    : selectedAccount?.has_wallets ? '' : selectedLocationStatus ? selectedLocationStatus.category_id ?? '' : selectedAccount?.category_id ?? ''
  const destinationCategoryId = destinationWallet
    ? selectedDestinationLocationStatus ? selectedDestinationLocationStatus.category_id ?? '' : destinationWallet.category_id ?? ''
    : destinationAccount?.has_wallets ? '' : selectedDestinationLocationStatus ? selectedDestinationLocationStatus.category_id ?? '' : destinationAccount?.category_id ?? ''
  const sourceCategoryForSubmission = type === 'Gasto'
    ? sourceCategoryId
    : type === 'Ingreso' || type === 'Transferencia' ? sourceCategoryId || categoryId : categoryId
  const destinationCategoryForSubmission = destinationCategoryId || destinationCategoryChoice
  const transferBlockReason = type === 'Transferencia' ? getTransferLocationError(
    { accountId, walletId, hasWallets: selectedAccount?.has_wallets ?? false },
    { accountId: destinationAccountId, walletId: destinationWalletId, hasWallets: destinationAccount?.has_wallets ?? false },
  ) : null
  const expenseBlockReason = type !== 'Gasto' ? ''
    : !selectedAccount ? 'Selecciona una cuenta.'
      : selectedAccount.has_wallets && !walletId ? 'Elige un bolsillo de esta cuenta para consultar su categoría y presupuesto.'
        : isLoadingStatuses ? 'Consultando el presupuesto del periodo…'
          : statusLoadFailed ? 'No pudimos verificar el presupuesto. Inténtalo de nuevo antes de guardar el gasto.'
            : !selectedLocationStatus?.category_id ? `No se puede guardar el gasto: ${selectedLocationStatus?.location_name ?? (sourceWallet ? `${selectedAccount.name} / ${sourceWallet.name}` : selectedAccount.name)} no tiene una categoría ni un presupuesto categorizado para este mes. Registra primero un ingreso o una transferencia para asignarlos.`
              : !selectedLocationStatus.budget_assigned ? `No se puede guardar el gasto: ${selectedLocationStatus.location_name} tiene la categoría ${selectedLocationStatus.category_name ?? ''}, pero no tiene presupuesto asignado para este mes.`
                : ''
  const hasSourceCopRate = sourceCurrency === 'COP' || (!!sourceCopRate && Number.isFinite(Number(sourceCopRate.value)) && Number(sourceCopRate.value) > 0)
  const hasDestinationCopRate = type !== 'Transferencia' || destinationCurrency === 'COP' || (!!destinationCopRate && Number.isFinite(Number(destinationCopRate.value)) && Number(destinationCopRate.value) > 0)
  const canSave = (type !== 'Gasto' || (!expenseBlockReason && !isLoadingStatuses)) && !transferBlockReason && (!isCurrencyConversion || exchangeRate !== null) && hasSourceCopRate && hasDestinationCopRate

  function optionDetails(status?: ExpenseLocationStatusWithYield, currencyCode = 'COP') {
    if (!status) return 'Sin categoría o presupuesto'
    const category = status.category_name ? `Categoría: ${status.category_name}` : 'Sin categoría'
    const assigned = status.assigned_amount + status.rollover_amount
    const budget = status.category_id && status.budget_assigned
      ? assigned !== 0 ? `Presupuesto: ${formatMoney(assigned, currencyCode)}` : `Financiado por transferencias: ${formatMoney(status.transfer_in, currencyCode)}`
      : 'Sin presupuesto este mes'
    return `${category} · ${budget} · Disponible: ${formatMoney(status.available_with_yield, currencyCode)}`
  }

  async function retryLocationStatuses() {
    if (!occurredPeriodMonth) return
    setIsLoadingStatuses(true)
    setStatusLoadFailed(false)
    try {
      const statuses = await refreshExpenseLocationStatuses(occurredPeriodMonth)
      setLocationStatuses(statuses)
      setStatusPeriodMonth(occurredPeriodMonth)
    } catch {
      setStatusLoadFailed(true)
    } finally {
      setIsLoadingStatuses(false)
    }
  }

  return (
    <div className="mt-8 space-y-8">
      {transaction.source !== 'manual' && transaction.source !== 'migration' && (
        <p className="feedback feedback-warning">
          Esta transacción se registró desde {transaction.source === 'ocr' ? 'una foto (OCR)' : transaction.source === 'email_webhook' ? 'un correo bancario' : transaction.source === 'telegram' ? 'Telegram' : 'WhatsApp'}. Editarla solo guarda los valores que dejes aquí; no vuelve a procesar el origen.
        </p>
      )}

      <form action={updateTransaction} className="space-y-5">
        <input type="hidden" name="id" value={transaction.id} />
        <input type="hidden" name="category_id" value={sourceCategoryForSubmission} />
        <input type="hidden" name="destination_category_id" value={type === 'Transferencia' ? destinationCategoryForSubmission : ''} />
        <input type="hidden" name="source_cop_rate" value={sourceCurrency === 'COP' ? '1' : sourceCopRate?.value ?? ''} />
        <input type="hidden" name="source_cop_rate_date" value={sourceCurrency === 'COP' ? occurredAt : sourceCopRate?.date ?? ''} />
        <input type="hidden" name="source_cop_rate_source" value={sourceCurrency === 'COP' ? 'cop' : sourceCopRate?.source ?? ''} />
        <input type="hidden" name="destination_cop_rate" value={type !== 'Transferencia' ? '' : destinationCurrency === 'COP' ? '1' : destinationCopRate?.value ?? ''} />
        <input type="hidden" name="destination_cop_rate_date" value={type !== 'Transferencia' ? '' : destinationCurrency === 'COP' ? occurredAt : destinationCopRate?.date ?? ''} />
        <input type="hidden" name="destination_cop_rate_source" value={type !== 'Transferencia' ? '' : destinationCurrency === 'COP' ? 'cop' : destinationCopRate?.source ?? ''} />

        <fieldset className="workspace-form-section">
          <legend className="workspace-form-section__title">Movimiento</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-transaction-type" className="block text-sm text-ledger-text">Tipo</label>
              <select id="edit-transaction-type" name="type" value={type} onChange={(e) => setType(e.target.value)} required className={inputClass}>
                {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                {transaction.type === 'Ahorro' && <option value="Ahorro">Ahorro (histórico)</option>}
              </select>
            </div>
            <div>
              <label htmlFor="edit-transaction-date" className="block text-sm text-ledger-text">Fecha</label>
              <input id="edit-transaction-date" type="date" lang="es-CO" name="occurred_at" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} required aria-describedby="edit-transaction-date-help" className={inputClass} />
              <p id="edit-transaction-date-help" className="mt-1.5 text-xs leading-5 text-ledger-muted">El movimiento se registra en el mes de esta fecha.</p>
            </div>
          </div>

        {type === 'Ahorro' && (
          <div>
            <label htmlFor="edit-transaction-savings-operation" className="block text-sm text-ledger-text">Operación de ahorro</label>
            <select id="edit-transaction-savings-operation" name="savings_operation" defaultValue={transaction.savings_operation ?? 'retiro'} required className={inputClass}>
              <option value="ingreso">Ingreso para el ahorro</option>
              <option value="retiro">Retiro o gasto del ahorro</option>
            </select>
          </div>
        )}
        </fieldset>

        <fieldset className="workspace-form-section">
          <legend className="workspace-form-section__title">Origen y categoría</legend>
          <p className="workspace-form-section__description">Elige dónde está el dinero y revisa la categoría que determina el presupuesto.</p>
        <div>
          <label htmlFor="edit-transaction-account" className="block text-sm text-ledger-text">Cuenta</label>
          <select id="edit-transaction-account" name="account_id" value={accountId} onChange={(e) => { setAccountId(e.target.value); setWalletId(''); setCategoryId(''); setDestinationAmount('') }} required className={inputClass}>
            {accounts.map((account) => {
              const status = statusByTarget.get(`account:${account.id}`)
              return <option key={account.id} value={account.id}>{account.name} · {account.currency_code}{account.has_wallets ? ' · Tiene bolsillos' : ` · ${optionDetails(status, account.currency_code)}`}</option>
            })}
          </select>
        </div>

        {selectedAccount?.has_wallets && (
          <div>
            <label htmlFor="edit-transaction-wallet" className="block text-sm text-ledger-text">Bolsillo</label>
            <select id="edit-transaction-wallet" name="wallet_id" value={walletId} onChange={(event) => { setWalletId(event.target.value); setCategoryId('') }} required className={inputClass}>
              <option value="">— Elige uno —</option>
              {walletsForAccount.map((wallet) => <option key={wallet.id} value={wallet.id}>{wallet.name} · {optionDetails(statusByTarget.get(`wallet:${wallet.id}`), sourceCurrency)}</option>)}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="edit-transaction-category" className="block text-sm text-ledger-text">{type === 'Transferencia' ? 'Categoría de origen' : 'Categoría'}</label>
          {type === 'Gasto' ? (
            <input id="edit-transaction-category" readOnly aria-readonly="true" value={selectedLocationStatus?.category_name ?? 'Sin categoría asignada'} className={`${inputClass} cursor-default bg-black/[0.03] text-ledger-muted`} />
          ) : (
            <select id="edit-transaction-category" value={type === 'Ingreso' || type === 'Transferencia' ? sourceCategoryId || categoryId : categoryId} onChange={(event) => setCategoryId(event.target.value)} disabled={(type === 'Ingreso' || type === 'Transferencia') && !!sourceCategoryId} required={type === 'Ingreso' || (type === 'Transferencia' && !sourceCategoryId)} className={inputClass}>
              <option value="">— Selecciona una categoría —</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          )}
        </div>
        {type === 'Ingreso' && !sourceCategoryId && <p className="text-xs text-ledger-muted">La categoría elegida se asignará a la cuenta o bolsillo al guardar este ingreso.</p>}
        {type === 'Gasto' && selectedLocationStatus && <LocationStatusSummary status={selectedLocationStatus} occurredAt={occurredAt} currencyCode={sourceCurrency} />}
        {type === 'Gasto' && expenseBlockReason && <div role="alert" className="feedback feedback-warning">
          <p>{expenseBlockReason}</p>
          {statusLoadFailed && <button type="button" onClick={retryLocationStatuses} className="mt-2 font-medium underline underline-offset-2">Reintentar consulta</button>}
        </div>}
        </fieldset>

        {type === 'Transferencia' && <fieldset className="workspace-form-section">
          <legend className="workspace-form-section__title">Destino</legend>
          <p className="workspace-form-section__description">El dinero y la asignación de presupuesto se actualizan en este destino.</p>
          <div>
            <label htmlFor="edit-transaction-destination-account" className="block text-sm text-ledger-text">Cuenta de destino</label>
            <select id="edit-transaction-destination-account" name="destination_account_id" value={destinationAccountId} onChange={(event) => { setDestinationAccountId(event.target.value); setDestinationWalletId(''); setDestinationCategoryChoice(''); setDestinationAmount('') }} required className={inputClass}>
              <option value="">— Selecciona una cuenta —</option>
              {accounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.currency_code}{account.has_wallets ? ' · Tiene bolsillos' : ''}</option>)}
            </select>
          </div>
          {destinationAccount?.has_wallets && <div>
            <label htmlFor="edit-transaction-destination-wallet" className="block text-sm text-ledger-text">Bolsillo de destino</label>
            <select id="edit-transaction-destination-wallet" name="destination_wallet_id" value={destinationWalletId} onChange={(event) => { setDestinationWalletId(event.target.value); setDestinationCategoryChoice('') }} required className={inputClass}>
              <option value="">— Elige uno —</option>
              {destinationWallets.map((wallet) => <option key={wallet.id} value={wallet.id}>{wallet.name} · {optionDetails(statusByTarget.get(`wallet:${wallet.id}`), destinationCurrency)}</option>)}
            </select>
          </div>}
          <div>
            <label htmlFor="edit-transaction-destination-category" className="block text-sm text-ledger-text">Categoría de destino</label>
            <select id="edit-transaction-destination-category" value={destinationCategoryId || destinationCategoryChoice} onChange={(event) => setDestinationCategoryChoice(event.target.value)} required={!destinationCategoryId} disabled={!!destinationCategoryId} className={inputClass}>
              <option value="">— Selecciona una categoría —</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </div>
          {!sourceCategoryId && <p className="text-xs text-ledger-muted">La categoría elegida quedará asignada al origen al guardar.</p>}
          {!destinationCategoryId && <p className="text-xs text-ledger-muted">La categoría elegida quedará asignada al destino al guardar.</p>}
          {transferBlockReason && <p role="alert" className="feedback feedback-warning">{transferBlockReason}</p>}
        </fieldset>}

        <fieldset className="workspace-form-section">
          <legend className="workspace-form-section__title">Importe y detalles</legend>
        <div>
          <label htmlFor="edit-transaction-description" className="block text-sm text-ledger-text">Descripción</label>
          <input id="edit-transaction-description" type="text" name="description" defaultValue={transaction.description ?? ''} className={inputClass} />
        </div>

        <div>
          <label htmlFor="edit-transaction-amount" className="block text-sm text-ledger-text">{isCurrencyConversion ? `Monto que sale (${sourceCurrency})` : `Monto (${sourceCurrency})`}</label>
          <input id="edit-transaction-amount" type="number" name="amount" min={sourceCurrency === 'COP' ? '1' : '0.000001'} step={sourceCurrency === 'COP' ? '1' : 'any'} value={amount} onChange={(event) => setAmount(event.target.value)} required aria-describedby="edit-transaction-amount-help" className={inputClass} />
          <p id="edit-transaction-amount-help" className="mt-1.5 text-xs leading-5 text-ledger-muted">Usa el importe real confirmado del movimiento.</p>
        </div>

        {isCurrencyConversion && <div className="rounded-xl border border-ledger-green/20 bg-ledger-green/5 p-4">
          <label htmlFor="edit-transaction-destination-amount" className="block text-sm font-medium text-ledger-text">Monto recibido en {destinationCurrency}
            <input id="edit-transaction-destination-amount" type="number" name="destination_amount" min={destinationCurrency === 'COP' ? '1' : '0.000001'} step={destinationCurrency === 'COP' ? '1' : 'any'} value={destinationAmount} onChange={(event) => setDestinationAmount(event.target.value)} required className={inputClass} />
          </label>
          <p aria-live="polite" className="mt-2 text-sm font-semibold text-ledger-green">{exchangeRate ? `Tasa efectiva: ${formatExchangeRate(exchangeRate, sourceCurrency, destinationCurrency)}` : 'Completa ambos importes para revisar la tasa.'}</p>
        </div>}

        <div className="space-y-3">
          <CopReferenceRateField currencyCode={sourceCurrency} value={sourceCopRate?.value ?? ''} rateDate={sourceCopRate?.date ?? ''} rateSource={sourceCopRate?.source ?? 'frankfurter_reference'} onChange={(value, source) => updateCopRate(sourceCurrency, value, source)} hasDailyReference={!!referenceRates[sourceCurrency]} onUseDailyReference={() => resetCopRate(sourceCurrency)} />
          {type === 'Transferencia' && destinationCurrency !== sourceCurrency && <CopReferenceRateField currencyCode={destinationCurrency} value={destinationCopRate?.value ?? ''} rateDate={destinationCopRate?.date ?? ''} rateSource={destinationCopRate?.source ?? 'frankfurter_reference'} onChange={(value, source) => updateCopRate(destinationCurrency, value, source)} hasDailyReference={!!referenceRates[destinationCurrency]} onUseDailyReference={() => resetCopRate(destinationCurrency)} />}
        </div>

        <div>
          <label htmlFor="edit-transaction-necessary" className="block text-sm text-ledger-text">¿Necesario?</label>
          <select id="edit-transaction-necessary" name="is_necessary" defaultValue={transaction.is_necessary === null ? '' : String(transaction.is_necessary)} className={inputClass}>
            <option value="">— No aplica —</option>
            <option value="true">Sí</option>
            <option value="false">No</option>
          </select>
        </div>
        </fieldset>

        {error && <p role="alert" className="feedback feedback-error">{decodeURIComponent(error)}</p>}

        <button type="submit" disabled={!canSave} className="btn btn-primary btn-full disabled:cursor-not-allowed disabled:opacity-55">
          {isLoadingStatuses ? 'Consultando presupuesto…' : expenseBlockReason ? 'Gasto no disponible para este destino' : transferBlockReason ? 'Completa la transferencia' : 'Guardar cambios'}
        </button>
      </form>

      <form
        action={deleteTransaction}
        onSubmit={(e) => {
          if (!confirm('¿Seguro que quieres eliminar esta transacción? No se puede deshacer.')) {
            e.preventDefault()
          }
        }}
      >
        <input type="hidden" name="id" value={transaction.id} />
        <fieldset className="workspace-form-section border-t border-red-200 pt-5">
          <legend className="text-sm font-semibold text-red-800">Acción irreversible</legend>
          <p className="text-sm leading-6 text-ledger-muted">Eliminar esta transacción no se puede deshacer.</p>
          <button type="submit" className="btn btn-danger btn-full">Eliminar transacción</button>
        </fieldset>
      </form>
    </div>
  )
}

function LocationStatusSummary({ status, occurredAt, currencyCode }: { status: ExpenseLocationStatusWithYield; occurredAt: string; currencyCode: string }) {
  const periodLabel = formatYearMonth(occurredAt.slice(0, 7))
  const assigned = status.assigned_amount + status.rollover_amount
  const budgetLabel = assigned !== 0 ? formatMoney(assigned, currencyCode) : status.transfer_in > 0 ? `Financiado por transferencias (${formatMoney(status.transfer_in, currencyCode)})` : formatMoney(assigned, currencyCode)
  return (
    <dl className="surface-card grid gap-1 p-3 text-xs sm:grid-cols-2">
      <div><dt className="inline text-ledger-muted">Ubicación: </dt><dd className="inline font-medium text-ledger-text">{status.location_name}</dd></div>
      <div><dt className="inline text-ledger-muted">Categoría asignada: </dt><dd className="inline font-medium text-ledger-text">{status.category_name ?? 'Sin asignar'}</dd></div>
      <div><dt className="inline text-ledger-muted">Presupuesto {periodLabel}: </dt><dd className="inline font-medium text-ledger-text">{budgetLabel}</dd></div>
      {status.transfer_in > 0 && <div><dt className="inline text-ledger-muted">Transferencias recibidas: </dt><dd className="inline font-medium text-ledger-text">{formatMoney(status.transfer_in, currencyCode)}</dd></div>}
      <div><dt className="inline text-ledger-muted">Gastado: </dt><dd className="inline font-medium text-ledger-text">{formatMoney(status.spent, currencyCode)}</dd></div>
      <div><dt className="inline text-ledger-muted">Rendimiento estimado: </dt><dd className="inline font-medium text-ledger-green">{formatMoney(status.estimated_yield, currencyCode)}</dd></div>
      <div><dt className="inline text-ledger-muted">Disponible: </dt><dd className={`inline font-medium ${status.available_with_yield < 0 ? 'text-red-700' : 'text-ledger-green'}`}>{formatMoney(status.available_with_yield, currencyCode)}</dd></div>
    </dl>
  )
}
