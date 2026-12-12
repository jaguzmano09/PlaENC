'use client'

import { useEffect, useMemo, useState } from 'react'
import { useFormStatus } from 'react-dom'
import Link from 'next/link'
import { formatYearMonth } from '@/lib/date-utils'
import { createManualTransaction, refreshExpenseLocationStatuses } from '@/lib/actions/transactions'
import type { ExpenseLocationStatusWithYield } from '@/lib/data/expense-location-status'
import { getTransferLocationError } from '@/lib/finance/transfer'
import { effectiveExchangeRate, formatExchangeRate, formatMoney } from '@/lib/finance/currency'
import { CopReferenceRateField } from '@/components/transactions/CopReferenceRateField'
import { useCopReferenceRates } from '@/lib/finance/use-cop-reference-rates'
import type { CopReferenceRates } from '@/lib/finance/exchange-rates'
import { suggestDestination, type DestinationPattern } from '@/lib/categorization/destination-suggestions'

const TYPES = ['Gasto', 'Ingreso', 'Transferencia', 'Inversion'] as const

const inputClass = 'input mt-1 w-full'

type Category = { id: string; name: string }
type Account = { id: string; name: string; category_id: string | null; has_wallets: boolean; currency_code: string }
type Wallet = { id: string; name: string; account_id: string; category_id: string | null }

export function NuevaTransaccionForm({
  categories,
  accounts,
  wallets,
  error,
  initialValues,
  initialType = 'Gasto',
  initialAccountId,
  initialWalletId,
  recurringObligationId,
  recurringDueDate,
  currentPeriodMonth,
  locationStatuses: initialLocationStatuses,
  purchaseDraftId,
  initialCopRates,
  destinationPatterns,
  guided = false,
}: {
  categories: Category[]
  accounts: Account[]
  wallets: Wallet[]
  error?: string
  initialValues?: { occurredAt?: string; description?: string; amount?: string }
  initialType?: typeof TYPES[number]
  initialAccountId?: string
  initialWalletId?: string
  recurringObligationId?: string
  recurringDueDate?: string
  currentPeriodMonth: string
  locationStatuses: ExpenseLocationStatusWithYield[]
  purchaseDraftId?: string
  initialCopRates: CopReferenceRates
  destinationPatterns: DestinationPattern[]
  guided?: boolean
}) {
  const selectableAccounts = purchaseDraftId ? accounts.filter((account) => account.currency_code === 'COP') : accounts
  const [step, setStep] = useState<'form' | 'confirm'>('form')
  const [validationError, setValidationError] = useState('')
  const [submissionId] = useState(() => crypto.randomUUID())

  const [occurredAt, setOccurredAt] = useState(() => {
    const today = new Date()
    const year = today.getFullYear()
    const month = String(today.getMonth() + 1).padStart(2, '0')
    const day = String(today.getDate()).padStart(2, '0')
    return initialValues?.occurredAt || `${year}-${month}-${day}`
  })
  const [type, setType] = useState<typeof TYPES[number]>(initialType)
  const [savingsOperation, setSavingsOperation] = useState<'ingreso' | 'retiro'>('ingreso')
  const [categoryId, setCategoryId] = useState('')
  const [reassignSourceCategory, setReassignSourceCategory] = useState(false)
  const [accountId, setAccountId] = useState(selectableAccounts.find((account) => account.id === initialAccountId)?.id ?? selectableAccounts[0]?.id ?? '')
  const [walletId, setWalletId] = useState(initialWalletId && wallets.some((wallet) => wallet.id === initialWalletId && wallet.account_id === (initialAccountId ?? selectableAccounts[0]?.id)) ? initialWalletId : '')
  const [destinationAccountId, setDestinationAccountId] = useState(selectableAccounts.find((account) => account.id !== (initialAccountId ?? selectableAccounts[0]?.id))?.id ?? selectableAccounts[0]?.id ?? '')
  const [destinationWalletId, setDestinationWalletId] = useState('')
  const [destinationCategoryChoice, setDestinationCategoryChoice] = useState('')
  const [reassignDestinationCategory, setReassignDestinationCategory] = useState(false)
  const [description, setDescription] = useState(initialValues?.description ?? '')
  const [dismissedSuggestion, setDismissedSuggestion] = useState('')
  const [amount, setAmount] = useState(initialValues?.amount ?? '')
  const [destinationAmount, setDestinationAmount] = useState('')
  const [isNecessary, setIsNecessary] = useState('')
  const [locationStatuses, setLocationStatuses] = useState(initialLocationStatuses)
  const [isLoadingStatuses, setIsLoadingStatuses] = useState(false)
  const [statusLoadFailed, setStatusLoadFailed] = useState(false)
  const selectedPeriodMonth = `${occurredAt.slice(0, 7)}-01`
  const [statusesPeriodMonth, setStatusesPeriodMonth] = useState(currentPeriodMonth)
  const statusesMatchSelectedPeriod = statusesPeriodMonth === selectedPeriodMonth

  useEffect(() => {
    let cancelled = false
    async function loadSelectedPeriod() {
      setIsLoadingStatuses(true)
      setStatusLoadFailed(false)
      try {
        const statuses = await refreshExpenseLocationStatuses(selectedPeriodMonth)
        if (!cancelled) {
          setLocationStatuses(statuses)
          setStatusesPeriodMonth(selectedPeriodMonth)
        }
      } catch {
        if (!cancelled) setStatusLoadFailed(true)
      } finally {
        if (!cancelled) setIsLoadingStatuses(false)
      }
    }
    if (/^\d{4}-\d{2}-01$/.test(selectedPeriodMonth)) void loadSelectedPeriod()
    return () => { cancelled = true }
  }, [selectedPeriodMonth])
  const destinationAccount = accounts.find((a) => a.id === destinationAccountId)
  const sourceCurrency = accounts.find((a) => a.id === accountId)?.currency_code ?? 'COP'
  const destinationCurrency = destinationAccount?.currency_code ?? 'COP'
  const copRateCurrencies = type === 'Transferencia' ? [sourceCurrency, destinationCurrency] : [sourceCurrency]
  const { rates: copRates, referenceRates, update: updateCopRate, reset: resetCopRate } = useCopReferenceRates(copRateCurrencies, occurredAt, initialCopRates)

  const statusByTarget = useMemo(
    () => new Map(locationStatuses.map((status) => [`${status.location_type}:${status.location_id}`, status])),
    [locationStatuses],
  )

  const selectedAccount = accounts.find((a) => a.id === accountId)
  const suggestion = suggestDestination(description, type, destinationPatterns)
  const suggestedAccount = suggestion && selectableAccounts.find((account) => account.id === suggestion.accountId)
  const suggestedWallet = suggestion?.walletId ? wallets.find((wallet) => wallet.id === suggestion.walletId && wallet.account_id === suggestion.accountId) : null
  const suggestedStatus = suggestion && statusByTarget.get(suggestion.walletId ? 'wallet:' + suggestion.walletId : 'account:' + suggestion.accountId)
  const eligible = type !== 'Gasto' || (statusesMatchSelectedPeriod && !isLoadingStatuses && !statusLoadFailed && suggestedStatus?.category_id && suggestedStatus.budget_assigned)
  const validSuggestion = suggestion && suggestedAccount && eligible &&
    (suggestedAccount.has_wallets ? suggestedWallet : !suggestion.walletId) &&
    (accountId !== suggestion.accountId || walletId !== (suggestion.walletId ?? '')) &&
    dismissedSuggestion !== type + ':' + description ? suggestion : null
  const walletsForAccount = useMemo(
    () => wallets.filter((w) => w.account_id === accountId),
    [wallets, accountId]
  )

  const categoryName = categories.find((c) => c.id === categoryId)?.name
  const walletName = wallets.find((w) => w.id === walletId)?.name
  const sourceCopRate = copRates[sourceCurrency]
  const destinationCopRate = copRates[destinationCurrency]
  const isCurrencyConversion = type === 'Transferencia' && sourceCurrency !== destinationCurrency
  const exchangeRate = isCurrencyConversion ? effectiveExchangeRate(Number(amount), Number(destinationAmount)) : null
  const destinationWallets = useMemo(() => wallets.filter((w) => w.account_id === destinationAccountId), [wallets, destinationAccountId])
  const destinationName = destinationAccount?.name
  const destinationWalletName = wallets.find((w) => w.id === destinationWalletId)?.name
  const sourceWallet = wallets.find((wallet) => wallet.id === walletId && wallet.account_id === accountId)
  const destinationWallet = wallets.find((wallet) => wallet.id === destinationWalletId && wallet.account_id === destinationAccountId)
  const selectedLocationStatus = sourceWallet
    ? statusByTarget.get(`wallet:${sourceWallet.id}`)
    : selectedAccount?.has_wallets ? undefined : statusByTarget.get(`account:${accountId}`)
  const selectedDestinationLocationStatus = destinationWallet
    ? statusByTarget.get(`wallet:${destinationWallet.id}`)
    : destinationAccount?.has_wallets ? undefined : statusByTarget.get(`account:${destinationAccountId}`)
  const sourceLegacyCategoryId = sourceWallet
    ? sourceWallet.category_id ?? ''
    : selectedAccount?.has_wallets ? '' : selectedAccount?.category_id ?? ''
  const destinationLegacyCategoryId = destinationWallet
    ? destinationWallet.category_id ?? ''
    : destinationAccount?.has_wallets ? '' : destinationAccount?.category_id ?? ''
  const assignedSourceCategoryId = statusesMatchSelectedPeriod && !isLoadingStatuses && !statusLoadFailed && selectedLocationStatus
    ? selectedLocationStatus.category_id ?? ''
    : sourceLegacyCategoryId
  const assignedDestinationCategoryId = statusesMatchSelectedPeriod && !isLoadingStatuses && !statusLoadFailed && selectedDestinationLocationStatus
    ? selectedDestinationLocationStatus.category_id ?? ''
    : destinationLegacyCategoryId
  const sourceCategoryForSubmission = type === 'Gasto'
    ? assignedSourceCategoryId
    : type === 'Transferencia' || type === 'Ingreso'
      ? reassignSourceCategory || !assignedSourceCategoryId ? categoryId || assignedSourceCategoryId : assignedSourceCategoryId
      : categoryId
  const destinationCategoryForSubmission = reassignDestinationCategory || !assignedDestinationCategoryId
    ? destinationCategoryChoice || assignedDestinationCategoryId
    : assignedDestinationCategoryId
  const transferBlockReason = type === 'Transferencia' ? getTransferLocationError(
    { accountId, walletId, hasWallets: selectedAccount?.has_wallets ?? false },
    { accountId: destinationAccountId, walletId: destinationWalletId, hasWallets: destinationAccount?.has_wallets ?? false },
  ) : null
  const expenseBlockReason = type !== 'Gasto' ? ''
    : !selectedAccount ? 'Selecciona una cuenta.'
      : selectedAccount.has_wallets && !walletId ? 'Elige un bolsillo de esta cuenta para consultar su categoría y presupuesto.'
        : statusLoadFailed ? 'No pudimos verificar el presupuesto. Inténtalo de nuevo antes de registrar el gasto.'
          : isLoadingStatuses || !statusesMatchSelectedPeriod ? 'Consultando el presupuesto del periodo…'
            : !selectedLocationStatus?.category_id ? `No se puede registrar el gasto: ${selectedLocationStatus?.location_name ?? (sourceWallet ? `${selectedAccount.name} / ${sourceWallet.name}` : selectedAccount.name)} no tiene una categoría ni un presupuesto categorizado para este mes. Registra primero un ingreso o una transferencia para asignarlos.`
              : !selectedLocationStatus.budget_assigned ? `No se puede registrar el gasto: ${selectedLocationStatus.location_name} tiene la categoría ${selectedLocationStatus.category_name ?? ''}, pero no tiene presupuesto asignado para este mes. Registra un ingreso o recibe una transferencia en este destino.`
                : ''
  const canContinueExpense = type !== 'Gasto' || (!expenseBlockReason && !isLoadingStatuses && statusesMatchSelectedPeriod)

  async function retryLocationStatuses() {
    setIsLoadingStatuses(true)
    setStatusLoadFailed(false)
    try {
      const statuses = await refreshExpenseLocationStatuses(selectedPeriodMonth)
      setLocationStatuses(statuses)
      setStatusesPeriodMonth(selectedPeriodMonth)
    } catch {
      setStatusLoadFailed(true)
    } finally {
      setIsLoadingStatuses(false)
    }
  }

  function handleContinue() {
    setValidationError('')
    if (!occurredAt || !accountId || !amount || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      setValidationError('Completa la fecha, elige una cuenta y escribe un monto mayor que cero.')
      return
    }
    if (!canContinueExpense) return
    if (selectedAccount?.has_wallets && !walletId) { setValidationError('Elige el bolsillo donde está el dinero.'); return }
    if ((type === 'Gasto' || type === 'Ingreso') && !sourceCategoryForSubmission) { setValidationError('Elige una categoría para el movimiento.'); return }
    if (type === 'Transferencia' && (transferBlockReason || !sourceCategoryForSubmission || !destinationCategoryForSubmission)) { setValidationError('Completa las categorías y el destino de la transferencia.'); return }
    if (isCurrencyConversion && (!exchangeRate || !Number.isFinite(Number(destinationAmount)))) { setValidationError('Escribe el monto que recibió la cuenta de destino.'); return }
    if (sourceCurrency !== 'COP' && (!sourceCopRate || !Number.isFinite(Number(sourceCopRate.value)) || Number(sourceCopRate.value) <= 0)) { setValidationError('Agrega una tasa de referencia a COP para la cuenta de origen.'); return }
    if (type === 'Transferencia' && destinationCurrency !== 'COP' && (!destinationCopRate || !Number.isFinite(Number(destinationCopRate.value)) || Number(destinationCopRate.value) <= 0)) { setValidationError('Agrega una tasa de referencia a COP para la cuenta de destino.'); return }
    setStep('confirm')
  }

  return (
    <form action={createManualTransaction} className="mt-8 space-y-5">
      {step === 'form' ? (
        <>
          <fieldset className="workspace-form-section">
            <legend className="workspace-form-section__title">Movimiento</legend>
            <div>
              <label htmlFor="transaction-description" className="block text-sm text-ledger-text">Descripción</label>
              <input id="transaction-description" type="text" value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
              {validSuggestion && suggestedAccount && <div className="mt-3 rounded-xl border border-ledger-green/20 bg-ledger-green/5 p-3 text-sm"><p>Según tus movimientos anteriores, ¿quieres usar <strong>{suggestedAccount.name}{suggestedWallet ? ` / ${suggestedWallet.name}` : ''}</strong>?</p><div className="mt-2 flex flex-wrap gap-3"><button type="button" className="btn btn-secondary" onClick={() => { setAccountId(validSuggestion.accountId); setWalletId(validSuggestion.walletId ?? ''); setCategoryId(''); setReassignSourceCategory(false); setDestinationAmount(''); setDismissedSuggestion(`${type}:${description}`) }}>Usar este destino</button><button type="button" className="btn-link" onClick={() => setDismissedSuggestion(`${type}:${description}`)}>Elegir otro</button></div></div>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="transaction-type" className="block text-sm text-ledger-text">Tipo</label>
                <select id="transaction-type" value={type} onChange={(e) => setType(e.target.value as typeof type)} required className={inputClass}>
                  {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="transaction-date" className="block text-sm text-ledger-text">Fecha</label>
                <input id="transaction-date" type="date" lang="es-CO" value={occurredAt} onChange={(e) => setOccurredAt(e.target.value)} required aria-describedby="transaction-date-help" className={inputClass} />
                <p id="transaction-date-help" className="mt-1.5 text-xs leading-5 text-ledger-muted">El presupuesto mostrado corresponde al mes de esta fecha: {formatYearMonth(selectedPeriodMonth.slice(0, 7))}.</p>
              </div>
            </div>

          {(type as string) === 'Ahorro' && (
            <div>
              <label htmlFor="transaction-savings-operation" className="block text-sm text-ledger-text">Operación de ahorro</label>
              <select id="transaction-savings-operation" value={savingsOperation} onChange={(e) => setSavingsOperation(e.target.value as typeof savingsOperation)} required className={inputClass}>
                <option value="ingreso">Ingreso para el ahorro</option>
                <option value="retiro">Retiro o gasto del ahorro</option>
              </select>
            </div>
          )}
          </fieldset>

          <fieldset className="workspace-form-section">
            <legend className="workspace-form-section__title">Origen y categoría</legend>
            <p className="workspace-form-section__description">Elige dónde está el dinero. La categoría asignada determina qué presupuesto se afecta.</p>
            <details className="rounded-xl border border-ledger-line bg-ledger-paper/80 px-3 text-sm">
              <summary className="cursor-pointer py-3 font-semibold text-ledger-green">¿Cómo se relacionan cuenta, categoría y presupuesto?</summary>
              <p className="pb-3 leading-6 text-ledger-muted">La cuenta o bolsillo indica dónde está tu dinero. La categoría indica para qué lo organizas, por ejemplo, Mercado. Un ingreso asignado crea presupuesto en ese destino. El disponible refleja lo que queda, teniendo en cuenta movimientos y ajustes del período.</p>
            </details>
          {selectableAccounts.length === 0 && <p className="feedback feedback-warning">{purchaseDraftId ? 'Para registrar esta compra necesitas una cuenta en COP.' : 'Para registrar un movimiento necesitas una cuenta.'} <Link href="/cuentas?create=1#crear-cuenta" className="font-semibold underline underline-offset-2">Crear una cuenta</Link></p>}
          <div>
            <label htmlFor="transaction-account" className="block text-sm text-ledger-text">Cuenta</label>
            <select id="transaction-account" value={accountId} onChange={(e) => { setAccountId(e.target.value); setWalletId(''); setCategoryId(''); setReassignSourceCategory(false); setDestinationAmount('') }} required className={inputClass}>
              {selectableAccounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.currency_code}</option>)}
            </select>
          </div>

          {selectedAccount?.has_wallets && (
            <div>
              <label htmlFor="transaction-wallet" className="block text-sm text-ledger-text">Bolsillo</label>
              <select id="transaction-wallet" value={walletId} onChange={(e) => { setWalletId(e.target.value); setCategoryId(''); setReassignSourceCategory(false) }} required className={inputClass}>
                <option value="">— Elige uno —</option>
                {walletsForAccount.map((wallet) => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
              </select>
              <p className="mt-1.5 text-xs leading-5 text-ledger-muted">Cada bolsillo tiene su propia categoría y presupuesto. Selecciona uno para ver su estado actual.</p>
              {walletsForAccount.length === 0 && <p className="mt-2 text-sm text-amber-800">Esta cuenta aún no tiene bolsillos activos. <Link href="/cuentas" className="font-semibold underline underline-offset-2">Ir a cuentas y bolsillos</Link></p>}
            </div>
          )}

          {selectedLocationStatus && <LocationStatusSummary status={selectedLocationStatus} currentPeriodMonth={selectedPeriodMonth} transactionType={type} role="source" currencyCode={sourceCurrency} showDateNote isLoading={!statusLoadFailed && (isLoadingStatuses || !statusesMatchSelectedPeriod)} hasError={statusLoadFailed} />}

          <div>
            <label htmlFor="transaction-category" className="block text-sm text-ledger-text">{type === 'Transferencia' ? 'Categoría de origen' : 'Categoría'}</label>
            {type === 'Gasto' ? (
              <input id="transaction-category" readOnly aria-readonly="true" value={selectedLocationStatus?.category_name ?? 'Sin categoría asignada'} className={`${inputClass} cursor-default bg-black/[0.03] text-ledger-muted`} />
            ) : (
            <>
            {(type === 'Ingreso' || type === 'Transferencia') && !!assignedSourceCategoryId && <label className="mt-2 flex min-h-10 items-center gap-2 text-xs text-ledger-muted">
              <input type="checkbox" checked={reassignSourceCategory} onChange={(event) => setReassignSourceCategory(event.target.checked)} />
              Cambiar categoría de esta ubicación para {formatYearMonth(selectedPeriodMonth.slice(0, 7))}
            </label>}
            <select id="transaction-category" value={(type === 'Transferencia' || type === 'Ingreso') && !reassignSourceCategory && assignedSourceCategoryId ? assignedSourceCategoryId : categoryId || assignedSourceCategoryId} onChange={(e) => setCategoryId(e.target.value)} required={type === 'Ingreso' || (type === 'Transferencia' && (!assignedSourceCategoryId || reassignSourceCategory))} disabled={(type === 'Transferencia' || type === 'Ingreso') && !!assignedSourceCategoryId && !reassignSourceCategory} className={inputClass}>
                <option value="">— Selecciona una categoría —</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </>
            )}
          </div>

          {(type === 'Ingreso' || type === 'Transferencia') && (reassignSourceCategory || !assignedSourceCategoryId) && <p className="text-xs text-ledger-muted">La categoría quedará asignada a esta ubicación desde el mes de la transacción. Los movimientos confirmados anteriores conservan su categoría.</p>}
          {type === 'Gasto' && expenseBlockReason && <div role="alert" className="feedback feedback-warning">
            <p>{expenseBlockReason}</p>
            {statusLoadFailed && <button type="button" onClick={retryLocationStatuses} className="mt-2 font-medium underline underline-offset-2">Reintentar consulta</button>}
          </div>}
          </fieldset>

          {type === 'Transferencia' && <fieldset className="workspace-form-section">
            <legend className="workspace-form-section__title">Destino</legend>
            <p className="workspace-form-section__description">El dinero y el presupuesto se mueven a esta cuenta o bolsillo.</p>
            <div>
              <label htmlFor="transaction-destination-account" className="block text-sm text-ledger-text">Cuenta de destino</label>
              <select id="transaction-destination-account" value={destinationAccountId} onChange={(e) => { setDestinationAccountId(e.target.value); setDestinationWalletId(''); setDestinationCategoryChoice(''); setReassignDestinationCategory(false); setDestinationAmount('') }} required className={inputClass}>
                {selectableAccounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.currency_code}</option>)}
              </select>
            </div>
            {destinationAccount?.has_wallets && <div>
              <label htmlFor="transaction-destination-wallet" className="block text-sm text-ledger-text">Bolsillo de destino</label>
              <select id="transaction-destination-wallet" value={destinationWalletId} onChange={(e) => { setDestinationWalletId(e.target.value); setDestinationCategoryChoice(''); setReassignDestinationCategory(false) }} required className={inputClass}>
                <option value="">— Elige uno —</option>
                {destinationWallets.map((wallet) => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
              </select>
            </div>}
            <div>
              <label htmlFor="transaction-destination-category" className="block text-sm text-ledger-text">Categoría de destino</label>
              {!!assignedDestinationCategoryId && <label className="mt-2 flex min-h-10 items-center gap-2 text-xs text-ledger-muted">
                <input type="checkbox" checked={reassignDestinationCategory} onChange={(event) => setReassignDestinationCategory(event.target.checked)} />
                Cambiar categoría de esta ubicación para {formatYearMonth(selectedPeriodMonth.slice(0, 7))}
              </label>}
              <select id="transaction-destination-category" value={reassignDestinationCategory || !assignedDestinationCategoryId ? destinationCategoryChoice || assignedDestinationCategoryId : assignedDestinationCategoryId} onChange={(e) => setDestinationCategoryChoice(e.target.value)} required={!assignedDestinationCategoryId || reassignDestinationCategory} disabled={!!assignedDestinationCategoryId && !reassignDestinationCategory} className={inputClass}>
                <option value="">— Selecciona una categoría —</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            {(reassignDestinationCategory || !assignedDestinationCategoryId) && <p className="text-xs text-ledger-muted">La categoría quedará asignada al destino desde el mes de la transacción. Los movimientos confirmados anteriores conservan su categoría.</p>}
            {selectedDestinationLocationStatus && <LocationStatusSummary status={selectedDestinationLocationStatus} currentPeriodMonth={selectedPeriodMonth} transactionType={type} role="destination" currencyCode={destinationCurrency} isLoading={!statusLoadFailed && (isLoadingStatuses || !statusesMatchSelectedPeriod)} hasError={statusLoadFailed} />}
            {transferBlockReason && <p role="alert" className="feedback feedback-warning">{transferBlockReason}</p>}
          </fieldset>}

          <fieldset className="workspace-form-section">
            <legend className="workspace-form-section__title">Importe y detalles</legend>
          <div>
            <label htmlFor="transaction-amount" className="block text-sm text-ledger-text">{isCurrencyConversion ? `Monto que sale (${sourceCurrency})` : `Monto (${sourceCurrency})`}</label>
            <input id="transaction-amount" type="number" min={sourceCurrency === 'COP' ? '1' : '0.000001'} step={sourceCurrency === 'COP' ? '1' : 'any'} value={amount} onChange={(e) => setAmount(e.target.value)} required aria-describedby="transaction-amount-help" className={inputClass} />
            <p id="transaction-amount-help" className="mt-1.5 text-xs leading-5 text-ledger-muted">Usa el importe real de este movimiento; no incluyas una estimación.</p>
          </div>

          {isCurrencyConversion && <section className="rounded-xl border border-ledger-green/20 bg-ledger-green/5 p-4">
            <h2 className="mb-3 text-sm font-semibold text-ledger-text">Cambio de moneda</h2>
            <label htmlFor="transaction-destination-amount" className="block text-sm font-medium text-ledger-text">Monto recibido en {destinationCurrency}
              <input id="transaction-destination-amount" type="number" min={destinationCurrency === 'COP' ? '1' : '0.000001'} step={destinationCurrency === 'COP' ? '1' : 'any'} value={destinationAmount} onChange={(e) => setDestinationAmount(e.target.value)} required className={inputClass} />
            </label>
            <p className="mt-2 text-xs leading-5 text-ledger-muted">Escribe el importe que llegó realmente al destino, después de las comisiones del cambio.</p>
            <p aria-live="polite" className="mt-3 text-sm font-semibold text-ledger-green">{exchangeRate ? `Tasa efectiva: ${formatExchangeRate(exchangeRate, sourceCurrency, destinationCurrency)}` : 'La tasa efectiva aparecerá al completar ambos importes.'}</p>
            {exchangeRate && <p className="mt-1 text-xs leading-5 text-ledger-muted">Comprueba esta tasa frente al comprobante P2P antes de guardar. No es una cotización de mercado.</p>}
          </section>}

          <div className="space-y-3">
            <CopReferenceRateField currencyCode={sourceCurrency} value={sourceCopRate?.value ?? ''} rateDate={sourceCopRate?.date ?? ''} rateSource={sourceCopRate?.source ?? 'frankfurter_reference'} onChange={(value, source) => updateCopRate(sourceCurrency, value, source)} hasDailyReference={!!referenceRates[sourceCurrency]} onUseDailyReference={() => resetCopRate(sourceCurrency)} />
            {type === 'Transferencia' && destinationCurrency !== sourceCurrency && <CopReferenceRateField currencyCode={destinationCurrency} value={destinationCopRate?.value ?? ''} rateDate={destinationCopRate?.date ?? ''} rateSource={destinationCopRate?.source ?? 'frankfurter_reference'} onChange={(value, source) => updateCopRate(destinationCurrency, value, source)} hasDailyReference={!!referenceRates[destinationCurrency]} onUseDailyReference={() => resetCopRate(destinationCurrency)} />}
          </div>

          <div>
            <label htmlFor="transaction-necessary" className="block text-sm text-ledger-text">¿Necesario?</label>
            <select id="transaction-necessary" value={isNecessary} onChange={(e) => setIsNecessary(e.target.value)} className={inputClass}>
              <option value="">— No aplica —</option>
              <option value="true">Sí</option>
              <option value="false">No</option>
            </select>
          </div>
          </fieldset>

          {(validationError || error) && <p role="alert" className="feedback feedback-error">{validationError || decodeURIComponent(error!)}</p>}

          <button type="button" onClick={handleContinue} disabled={!canContinueExpense || !!transferBlockReason} className="btn btn-primary btn-full disabled:cursor-not-allowed disabled:opacity-55">
            {statusLoadFailed && type === 'Gasto' ? 'Presupuesto no disponible' : isLoadingStatuses ? 'Consultando presupuesto…' : expenseBlockReason ? 'Gasto no disponible para este destino' : transferBlockReason ? 'Completa la transferencia' : 'Continuar'}
          </button>
        </>
      ) : (
        <>
          {selectedPeriodMonth.slice(0, 7) !== currentPeriodMonth.slice(0, 7) && (
            <p role="status" className="feedback feedback-warning">
              Movimiento histórico: el periodo financiero seleccionado es {formatYearMonth(selectedPeriodMonth.slice(0, 7))}. Confirma que el registro corresponde a esa fecha y no al mes actual.
            </p>
          )}
          <div className="rounded-sm border border-black/10 bg-white p-4">
            <p className="text-sm font-medium text-ledger-text">Revisa antes de confirmar</p>
            <dl className="mt-3 space-y-1.5 text-sm">
              <Row label="Fecha" value={new Date(occurredAt + 'T00:00:00').toLocaleDateString('es-CO')} />
              <Row label="Tipo" value={isCurrencyConversion ? 'Cambio de moneda' : type} />
              {(type as string) === 'Ahorro' && <Row label="Operación" value={savingsOperation === 'ingreso' ? 'Ingreso para el ahorro' : 'Retiro o gasto del ahorro'} />}
              <Row label={type === 'Transferencia' ? 'Categoría de origen' : 'Categoría'} value={type === 'Gasto' ? selectedLocationStatus?.category_name ?? 'Sin asignar' : (type === 'Transferencia' || type === 'Ingreso') ? categories.find((category) => category.id === sourceCategoryForSubmission)?.name ?? 'Sin asignar' : categoryName ?? '—'} />
              <Row label="Cuenta" value={selectedAccount?.name ?? ''} />
              {walletName && <Row label="Bolsillo" value={walletName} />}
              {type === 'Transferencia' && <>
                <Row label="Destino" value={destinationName ?? ''} />
                {destinationWalletName && <Row label="Bolsillo de destino" value={destinationWalletName} />}
                <Row label="Categoría de destino" value={categories.find((category) => category.id === destinationCategoryForSubmission)?.name ?? 'Sin asignar'} />
              </>}
              <Row label="Descripción" value={description || '—'} />
              {sourceCurrency !== 'COP' && <Row label={`Referencia COP · ${sourceCurrency}`} value={`${formatMoney(Number(sourceCopRate?.value ?? 0), 'COP')} · ${sourceCopRate?.date ?? 'sin fecha'}`} />}
              {type === 'Transferencia' && destinationCurrency !== 'COP' && destinationCurrency !== sourceCurrency && <Row label={`Referencia COP · ${destinationCurrency}`} value={`${formatMoney(Number(destinationCopRate?.value ?? 0), 'COP')} · ${destinationCopRate?.date ?? 'sin fecha'}`} />}
              <Row label={isCurrencyConversion ? 'Sale' : 'Monto'} value={formatMoney(Number(amount), sourceCurrency)} />
              {isCurrencyConversion && <><Row label="Llega" value={formatMoney(Number(destinationAmount), destinationCurrency)} /><Row label="Tasa efectiva" value={formatExchangeRate(exchangeRate ?? 0, sourceCurrency, destinationCurrency)} /></>}
              {isNecessary && <Row label="¿Necesario?" value={isNecessary === 'true' ? 'Sí' : 'No'} />}
            </dl>
          </div>

          {/* Submit the values shown in the confirmation step. */}
          <input type="hidden" name="occurred_at" value={occurredAt} />
          {guided && <input type="hidden" name="guided" value="1" />}
          <input type="hidden" name="type" value={type} />
          <input type="hidden" name="submission_id" value={submissionId} />
          {recurringObligationId && recurringDueDate && <><input type="hidden" name="recurring_obligation_id" value={recurringObligationId} /><input type="hidden" name="recurring_due_date" value={recurringDueDate} /></>}
          {purchaseDraftId && <input type="hidden" name="purchase_draft_id" value={purchaseDraftId} />}
          <input type="hidden" name="savings_operation" value={(type as string) === 'Ahorro' ? savingsOperation : ''} />
          <input type="hidden" name="category_id" value={sourceCategoryForSubmission} />
          <input type="hidden" name="account_id" value={accountId} />
          <input type="hidden" name="wallet_id" value={walletId} />
          <input type="hidden" name="destination_account_id" value={type === 'Transferencia' ? destinationAccountId : ''} />
          <input type="hidden" name="destination_wallet_id" value={type === 'Transferencia' ? destinationWalletId : ''} />
          <input type="hidden" name="destination_category_id" value={type === 'Transferencia' ? destinationCategoryForSubmission : ''} />
          <input type="hidden" name="description" value={description} />
          <input type="hidden" name="amount" value={amount} />
          <input type="hidden" name="destination_amount" value={isCurrencyConversion ? destinationAmount : ''} />
          <input type="hidden" name="source_cop_rate" value={sourceCurrency === 'COP' ? '1' : sourceCopRate?.value ?? ''} />
          <input type="hidden" name="source_cop_rate_date" value={sourceCurrency === 'COP' ? occurredAt : sourceCopRate?.date ?? ''} />
          <input type="hidden" name="source_cop_rate_source" value={sourceCurrency === 'COP' ? 'cop' : sourceCopRate?.source ?? ''} />
          <input type="hidden" name="destination_cop_rate" value={type !== 'Transferencia' ? '' : destinationCurrency === 'COP' ? '1' : destinationCopRate?.value ?? ''} />
          <input type="hidden" name="destination_cop_rate_date" value={type !== 'Transferencia' ? '' : destinationCurrency === 'COP' ? occurredAt : destinationCopRate?.date ?? ''} />
          <input type="hidden" name="destination_cop_rate_source" value={type !== 'Transferencia' ? '' : destinationCurrency === 'COP' ? 'cop' : destinationCopRate?.source ?? ''} />
          <input type="hidden" name="is_necessary" value={isNecessary} />

          {error && <p role="alert" className="feedback feedback-error">{decodeURIComponent(error)}</p>}

          <div className="flex gap-3">
            <button type="button" onClick={() => setStep('form')} className="btn btn-secondary flex-1">
              Corregir
            </button>
            <ConfirmButton />
          </div>
        </>
      )}
    </form>
  )
}

function ConfirmButton() {
  const { pending } = useFormStatus()

  return (
    <button type="submit" disabled={pending} className="btn btn-primary flex-1 disabled:cursor-not-allowed disabled:opacity-60">
      {pending ? 'Guardando...' : 'Confirmar'}
    </button>
  )
}

function LocationStatusSummary({ status, currentPeriodMonth, transactionType, role, currencyCode, showDateNote = false, isLoading, hasError }: {
  status: ExpenseLocationStatusWithYield
  currentPeriodMonth: string
  transactionType: typeof TYPES[number]
  role: 'source' | 'destination'
  currencyCode: string
  showDateNote?: boolean
  isLoading: boolean
  hasError: boolean
}) {
  const periodLabel = formatYearMonth(currentPeriodMonth.slice(0, 7))
  const assigned = status.assigned_amount + status.rollover_amount
  const budgetLabel = !status.category_id || !status.budget_assigned
    ? 'Sin asignar'
    : assigned !== 0 ? formatMoney(assigned, currencyCode) : `Transferencias (${formatMoney(status.transfer_in, currencyCode)})`
  const state = isLoading
    ? { label: 'Consultando', classes: 'bg-black/5 text-ledger-muted' }
    : hasError
      ? { label: 'Estado no disponible', classes: 'bg-red-100 text-red-800' }
      : !status.category_id
        ? { label: 'Sin categoría', classes: 'bg-amber-100 text-amber-900' }
        : !status.budget_assigned
          ? { label: 'Sin presupuesto', classes: 'bg-amber-100 text-amber-900' }
          : status.available_with_yield < 0
            ? { label: status.rollover_amount < 0 ? 'Déficit arrastrado' : 'Sobre presupuesto', classes: 'bg-red-100 text-red-800' }
            : { label: 'Disponible para gastos', classes: 'bg-ledger-green/10 text-ledger-green' }

  return (
    <section aria-label={`Estado actual de ${status.location_name}`} aria-busy={isLoading} className="overflow-hidden rounded-xl border border-black/[0.07] bg-[#f8faf8]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] px-4 py-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ledger-muted">Estado del periodo · {periodLabel}</p>
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ledger-muted">{status.location_name}</p>
          <p className="mt-0.5 truncate text-sm font-semibold text-ledger-text">{status.category_name ?? 'Sin categoría asignada'}</p>
        </div>
        <span aria-live="polite" className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${state.classes}`}>{state.label}</span>
      </div>

      {isLoading || hasError ? (
        <p role="status" className={`px-4 py-4 text-xs leading-5 ${hasError ? 'text-red-800' : 'text-ledger-muted'}`}>
          {hasError ? 'No pudimos consultar el presupuesto de este periodo.' : `Consultando el presupuesto de ${periodLabel}…`}
        </p>
      ) : <dl className="grid grid-cols-2 divide-x divide-y divide-black/[0.06] sm:grid-cols-4 sm:divide-y-0 [&>div]:min-w-0 [&>div]:px-4 [&>div]:py-3 [&>div>dt]:block [&>div>dt]:text-[10px] [&>div>dd]:mt-1 [&>div>dd]:block [&>div>dd]:text-sm [&>div>dd]:font-semibold [&>div>dd]:tabular-nums">
      <div><dt className="inline text-ledger-muted">Presupuesto: </dt><dd className="inline font-medium text-ledger-text">{budgetLabel}</dd></div>
      {status.transfer_in > 0 && <div><dt className="inline text-ledger-muted">Transferencias recibidas: </dt><dd className="inline font-medium text-ledger-text">{formatMoney(status.transfer_in, currencyCode)}</dd></div>}
      <div><dt className="inline text-ledger-muted">Gastado: </dt><dd className="inline font-medium text-ledger-text">{formatMoney(status.spent, currencyCode)}</dd></div>
      <div><dt className="inline text-ledger-muted">Rendimiento estimado: </dt><dd className="inline font-medium text-ledger-green">{formatMoney(status.estimated_yield, currencyCode)}</dd></div>
      <div><dt className="inline text-ledger-muted">Disponible: </dt><dd className={`inline font-medium ${status.available_with_yield < 0 ? 'text-red-700' : 'text-ledger-green'}`}>{formatMoney(status.available_with_yield, currencyCode)}</dd></div>
      </dl>}
      {!isLoading && !hasError && !status.category_id && <p className="border-t border-black/[0.06] px-4 py-2.5 text-xs leading-5 text-ledger-muted">{transactionType === 'Ingreso' && role === 'source' ? 'La categoría que seleccionaste se asignará al registrar este ingreso.' : transactionType === 'Transferencia' ? `La categoría de ${role === 'source' ? 'origen' : 'destino'} se asignará al confirmar la transferencia.` : 'Registra un ingreso o una transferencia para asignar la categoría y habilitar su presupuesto.'}</p>}
      {!isLoading && !hasError && status.category_id && !status.budget_assigned && <p className="border-t border-black/[0.06] px-4 py-2.5 text-xs leading-5 text-ledger-muted">{transactionType === 'Ingreso' ? 'Este ingreso asignará presupuesto a la ubicación al confirmar.' : transactionType === 'Transferencia' && role === 'destination' ? 'Esta transferencia asignará fondos a este destino al confirmar.' : 'Registra un ingreso o recibe una transferencia en este destino para asignar el presupuesto.'}</p>}
      {showDateNote && !isLoading && !hasError && <p className="border-t border-black/[0.06] px-4 py-2.5 text-xs leading-5 text-ledger-muted">Este resumen corresponde al mes de la fecha seleccionada.</p>}
    </section>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-ledger-muted">{label}</dt>
      <dd className="text-ledger-text">{value}</dd>
    </div>
  )
}
