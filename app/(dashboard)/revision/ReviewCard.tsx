'use client'

import { useMemo, useState } from 'react'
import { confirmTransaction, discardTransaction, reclassifyOcrDraftAsTransfer } from '@/lib/actions/review'
import { formatMoney } from '@/lib/finance/currency'

type Category = { id: string; name: string }
type Account = { id: string; name: string; has_wallets: boolean; category_id: string | null; currency_code: string }
type Wallet = { id: string; name: string; account_id: string; category_id: string | null }
type Transaction = {
  id: string
  occurred_at: string
  description: string | null
  amount: number
  type: string
  category_id: string | null
  account_id: string | null
  wallet_id: string | null
  ai_confidence: number | null
  source: string
  raw_data: { engine?: string; date_inferred?: boolean; amount_conflict?: boolean; document_kind?: string } | null
}

const inputClass = 'input mt-1 w-full'

function ConfidenceBadge({ confidence }: { confidence: number | null }) {
  if (confidence === null) return null
  const percent = Math.round(confidence * 100)
  const color = confidence >= 0.85 ? 'text-ledger-green' : confidence >= 0.6 ? 'text-amber-600' : 'text-red-700'
  return <span className={`text-xs ${color}`}>{percent}% de confianza en la lectura</span>
}

function sourceLabel(source: string) {
  if (source === 'ocr') return 'Foto del comprobante · OCR'
  if (source === 'email_webhook') return 'Correo bancario'
  if (source === 'telegram') return 'Telegram'
  if (source === 'whatsapp') return 'WhatsApp'
  if (source === 'migration') return 'Importado'
  return 'Registro manual'
}

export function ReviewCard({ transaction, categories, accounts, wallets, periodMonth, monthlyCategories }: {
  transaction: Transaction
  categories: Category[]
  accounts: Account[]
  wallets: Wallet[]
  periodMonth: string
  monthlyCategories: Array<[string, string | null]>
}) {
  const categoryByLocation = new Map(monthlyCategories)
  const categoryForLocation = (accountId: string, walletId: string | null, account?: Account) => {
    const key = `${walletId ? 'wallet' : 'account'}:${walletId ?? accountId}`
    return categoryByLocation.has(key)
      ? categoryByLocation.get(key) ?? null
      : walletId
        ? wallets.find((wallet) => wallet.id === walletId)?.category_id ?? null
        : account?.has_wallets ? null : account?.category_id ?? null
  }
  const initialAccount = accounts.find((account) => account.id === transaction.account_id) ?? accounts[0]
  const initialAccountId = initialAccount?.id ?? ''
  const initialWallet = wallets.find((wallet) => wallet.id === transaction.wallet_id && wallet.account_id === initialAccountId)
  const initialAssignedCategory = initialAccount ? categoryForLocation(initialAccount.id, initialWallet?.id ?? null, initialAccount) : null
  const [accountId, setAccountId] = useState(initialAccountId)
  const [walletId, setWalletId] = useState(initialWallet?.id ?? '')
  const [categoryId, setCategoryId] = useState(initialAssignedCategory
    ?? (transaction.type === 'Gasto' || !categories.some((category) => category.id === transaction.category_id) ? '' : transaction.category_id ?? ''))
  const selectedAccount = accounts.find((a) => a.id === accountId)
  const transactionCurrencyCode = initialAccount?.currency_code ?? 'COP'
  const walletsForAccount = useMemo(
    () => wallets.filter((w) => w.account_id === accountId),
    [wallets, accountId]
  )
  const requiresWallet = Boolean(selectedAccount?.has_wallets || walletsForAccount.length > 0)
  const selectedWallet = walletsForAccount.find((wallet) => wallet.id === walletId)
  const assignedCategoryId = selectedAccount
    ? categoryForLocation(selectedAccount.id, requiresWallet ? selectedWallet?.id ?? null : null, selectedAccount)
    : null
  const [reassignCategory, setReassignCategory] = useState(false)
  const displayedCategoryId = transaction.type === 'Gasto'
    ? assignedCategoryId ?? ''
    : transaction.type === 'Ingreso' && !reassignCategory
      ? assignedCategoryId ?? ''
      : categoryId || assignedCategoryId || ''
  const canConfirm = Boolean(accountId && (!requiresWallet || selectedWallet) && categoryId && (transaction.type !== 'Gasto' || assignedCategoryId))
  const fieldId = (name: string) => `review-${transaction.id}-${name}`

  function chooseAccount(nextAccountId: string) {
    const nextAccount = accounts.find((account) => account.id === nextAccountId)
    const hasWallets = Boolean(nextAccount?.has_wallets || wallets.some((wallet) => wallet.account_id === nextAccountId))
    setAccountId(nextAccountId)
    setWalletId('')
    setReassignCategory(false)
    setCategoryId(hasWallets || !nextAccount ? '' : categoryForLocation(nextAccountId, null, nextAccount) ?? '')
  }

  function chooseWallet(nextWalletId: string) {
    setWalletId(nextWalletId)
    setReassignCategory(false)
    setCategoryId(categoryForLocation(accountId, nextWalletId || null, selectedAccount) ?? '')
  }

  return (
    <details className="rounded-xl border border-black/10 bg-white">
      <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ledger-green/40 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ledger-text">{transaction.description || 'Movimiento sin descripción'}</p>
          <p className="mt-1 text-xs text-ledger-muted">
            {new Date(transaction.occurred_at + 'T00:00:00').toLocaleDateString('es-CO')} · {transaction.type} · {sourceLabel(transaction.source)}
          </p>
        </div>
        <p className="row-span-2 max-w-[10rem] break-words text-right font-serif text-lg tabular-nums text-ledger-text sm:text-xl" aria-label={`Monto ${formatMoney(Number(transaction.amount), transactionCurrencyCode)}`}>
          {formatMoney(Number(transaction.amount), transactionCurrencyCode)}
        </p>
        <div className="flex min-w-0 items-center gap-2">
          <ConfidenceBadge confidence={transaction.ai_confidence} />
          <span className="text-xs text-ledger-muted">Abrir revisión</span>
        </div>
      </summary>
      <div className="border-t border-black/10 p-4 sm:p-6">
      {transaction.source === 'ocr' && transaction.raw_data?.engine === 'processing' && <p role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">La lectura automática no guardó resultados. Puedes completar los campos manualmente; este borrador no afecta tus saldos ni presupuestos hasta que lo confirmes.</p>}
      {transaction.source === 'ocr' && transaction.raw_data?.engine !== 'processing' && Number(transaction.amount) <= 0 && transaction.raw_data?.document_kind !== 'transfer' && <p role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">No encontramos un monto confiable en esta imagen. Completa y verifica fecha, monto y descripción antes de confirmar.</p>}
      {transaction.source === 'ocr' && transaction.raw_data?.date_inferred && transaction.raw_data?.document_kind !== 'transfer' && <p role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">No pudimos identificar una fecha confiable del comprobante. Selecciónala antes de confirmar.</p>}
      {transaction.source === 'ocr' && transaction.raw_data?.amount_conflict && transaction.raw_data?.document_kind !== 'transfer' && <p role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">Las lecturas automáticas dieron montos distintos. Escribe el total del comprobante antes de confirmar.</p>}
      {transaction.source === 'ocr' && <section role={transaction.raw_data?.document_kind === 'transfer' ? 'alert' : undefined} className={`mb-4 rounded-xl p-4 text-sm leading-6 ${transaction.raw_data?.document_kind === 'transfer' ? 'border border-amber-300 bg-amber-50 text-amber-950' : 'border border-ledger-line bg-ledger-paper/65 text-ledger-text'}`}><h3 className="font-semibold">{transaction.raw_data?.document_kind === 'transfer' ? 'Parece una transferencia entre cuentas' : '¿Este comprobante era una transferencia?'}</h3><p className="mt-1 text-ledger-muted">Al continuar, este borrador se marcará como descartado para evitar registrarlo dos veces. La transferencia solo se guardará cuando revises y confirmes el siguiente formulario.</p><form action={reclassifyOcrDraftAsTransfer} className="mt-3"><input type="hidden" name="id" value={transaction.id} /><button type="submit" className="btn btn-secondary min-h-11 w-full sm:w-auto">Revisar como transferencia</button></form></section>}
      {transaction.raw_data?.document_kind !== 'transfer' && (
      <form action={confirmTransaction} className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
        <input type="hidden" name="id" value={transaction.id} />

        <div className="min-w-0 sm:col-span-2">
          <label htmlFor={fieldId('description')} className="text-xs text-ledger-muted">Descripción</label>
          <input id={fieldId('description')} name="description" defaultValue={transaction.description ?? ''} className={inputClass} />
        </div>

        <div>
          <label htmlFor={fieldId('date')} className="text-xs text-ledger-muted">Fecha</label>
          <input id={fieldId('date')} type="date" lang="es-CO" name="occurred_at" defaultValue={transaction.raw_data?.date_inferred ? '' : transaction.occurred_at} required className={inputClass} />
        </div>

        <div>
          <label htmlFor={fieldId('amount')} className="text-xs text-ledger-muted">Monto</label>
          <input id={fieldId('amount')} type="number" name="amount" min="1" step="1" required defaultValue={transaction.raw_data?.amount_conflict ? '' : transaction.amount || ''} className={inputClass} />
        </div>

        <div>
          <label htmlFor={fieldId('account')} className="text-xs text-ledger-muted">Cuenta</label>
          <select id={fieldId('account')} name="account_id" value={accountId} onChange={(e) => chooseAccount(e.target.value)} className={inputClass}>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.currency_code}</option>)}
          </select>
        </div>

        {requiresWallet && (
          <div>
            <label htmlFor={fieldId('wallet')} className="text-xs text-ledger-muted">Bolsillo</label>
            <select id={fieldId('wallet')} name="wallet_id" value={walletId} onChange={(event) => chooseWallet(event.target.value)} required className={inputClass}>
              <option value="">Selecciona un bolsillo</option>
              {walletsForAccount.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
        )}

        <div>
          <label htmlFor={fieldId('category')} className="text-xs text-ledger-muted">Categoría</label>
          {transaction.type === 'Ingreso' && assignedCategoryId && <label className="mb-2 flex min-h-10 items-center gap-2 text-xs text-ledger-muted">
            <input type="checkbox" checked={reassignCategory} onChange={(event) => setReassignCategory(event.target.checked)} />
            Cambiar categoría de esta ubicación para {periodMonth.slice(0, 7)}
          </label>}
          <select id={fieldId('category')} name="category_id" value={displayedCategoryId} onChange={(event) => setCategoryId(event.target.value)} disabled={(Boolean(assignedCategoryId) && (transaction.type === 'Gasto' || !reassignCategory))} required className={inputClass}>
            <option value="">Sin categoría asignada</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {(assignedCategoryId && (transaction.type === 'Gasto' || !reassignCategory)) && <input type="hidden" name="category_id" value={assignedCategoryId} />}
        </div>

        {requiresWallet && !selectedWallet && <p role="alert" className="min-w-0 sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">Selecciona un bolsillo de {selectedAccount?.name ?? 'esta cuenta'} antes de confirmar.</p>}
        {transaction.type === 'Gasto' && (!requiresWallet || selectedWallet) && !assignedCategoryId && <p role="alert" className="min-w-0 sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">{selectedWallet?.name ?? selectedAccount?.name ?? 'Esta ubicación'} no tiene categoría ni presupuesto asignado. Registra primero un ingreso allí para poder confirmar el gasto.</p>}

        <div className="mt-2 min-w-0 sm:col-span-2">
          <button
            type="submit"
            disabled={!canConfirm}
            className="btn btn-primary btn-full"
          >
            Confirmar
          </button>
        </div>
      </form>
      )}

      <form action={discardTransaction} className="mt-2">
        <input type="hidden" name="id" value={transaction.id} />
        <button
          type="submit"
          className="btn btn-danger btn-full"
        >
          Descartar (no es un gasto real)
        </button>
      </form>
      </div>
    </details>
  )
}
