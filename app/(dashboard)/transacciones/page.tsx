import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { WorkspacePageHeader } from '@/components/ui/WorkspacePageHeader'
import type { Database } from '@/src/types/database.types'
import { formatMoney } from '@/lib/finance/currency'

type TransactionType = Database['public']['Enums']['transaction_type']
type TransactionStatus = Database['public']['Enums']['transaction_status']

interface Category {
  id: string
  name: string
}

interface Account {
  id: string
  name: string
  currency_code: string
}

interface Transaction {
  id: string
  occurred_at: string
  type: string
  description: string | null
  amount: number
  destination_amount: number | null
  account_id: string
  status: string
  destination_account_id: string | null
  destination_wallet_id: string | null
  destination_category_id: string | null
  categories: {
    name: string
  } | null
  accounts: {
    name: string
  } | null
  wallets: {
    name: string
  } | null
}

const STATUS_LABEL: Record<string, string> = {
  confirmada: 'Confirmada',
  pendiente_revision: 'Pendiente',
  duplicado: 'Duplicado',
  descartada: 'Descartada',
}

const TYPES = ['Gasto', 'Ingreso', 'Transferencia', 'Ahorro', 'Inversion']
const PAGE_SIZE = 50
const FILTER_KEYS = ['period', 'year', 'month', 'category_id', 'account_id', 'type', 'status'] as const
type TransactionFilters = { period?: string; year?: string; month?: string; category_id?: string; account_id?: string; type?: string; status?: string; page?: string }

const selectClass = 'input mt-1'

function getMonthRange(period: string) {
  const [year, month] = period.split('-')

  const nextMonth =
    month === '12'
      ? '01'
      : String(Number(month) + 1).padStart(2, '0')

  const nextYear =
    month === '12'
      ? String(Number(year) + 1)
      : year

  return {
    start: `${year}-${month}-01`,
    end: `${nextYear}-${nextMonth}-01`,
  }
}

function transactionPageHref(page: number, filters: TransactionFilters) {
  const params = new URLSearchParams()
  for (const key of FILTER_KEYS) {
    const value = filters[key]
    if (value) params.set(key, value)
  }
  if (page > 1) params.set('page', String(page))
  const query = params.toString()
  return query ? `/transacciones?${query}` : '/transacciones'
}

export default async function TransaccionesPage({
  searchParams,
}: {
  searchParams: Promise<TransactionFilters>
}) {
  const filters = await searchParams
  const supabase = await createClient()

  const [
    { data: rawCategories, error: categoriesError },
    { data: rawAccounts, error: accountsError },
    { data: rawWallets, error: walletsError },
  ] = await Promise.all([
    supabase
      .from('categories')
      .select('id, name')
      .order('name'),

    supabase
      .from('accounts')
      .select('id, name, currency_code')
      .order('name'),
    supabase.from('wallets').select('id, name').eq('is_active', true),
  ])
  if (categoriesError || accountsError || walletsError) throw new Error('Transaction filters could not be loaded')

  const categories = (rawCategories ?? []) as Category[]
  const accounts = (rawAccounts ?? []) as Account[]

  const selectedPeriod =
    filters.period?.match(/^\d{4}-(0[1-9]|1[0-2])$/)
      ? filters.period
      : filters.year && filters.month
        ? `${filters.year}-${filters.month}`
        : ''
  const pageNumber = /^\d+$/.test(filters.page ?? '') ? Math.max(1, Number(filters.page)) : 1
  const safePageNumber = Math.min(pageNumber, 100000)

  let query = supabase
    .from('transactions')
    .select(
      'id, occurred_at, type, description, amount, destination_amount, account_id, status, destination_account_id, destination_wallet_id, destination_category_id, categories:categories!transactions_category_id_fkey(name), accounts:accounts!transactions_account_id_fkey(name), wallets:wallets!transactions_wallet_id_fkey(name)',
      { count: 'exact' },
    )
    .order('occurred_at', { ascending: false })
    .order('id', { ascending: false })

  if (selectedPeriod) {
    const { start, end } = getMonthRange(selectedPeriod)

    query = query
      .gte('occurred_at', start)
      .lt('occurred_at', end)
  } else if (filters.year) {
    query = query
      .gte('occurred_at', `${filters.year}-01-01`)
      .lt(
        'occurred_at',
        `${Number(filters.year) + 1}-01-01`
      )
  }

  if (filters.category_id) {
    query = query.eq('category_id', filters.category_id)
  }

  if (filters.account_id) {
    query = query.eq('account_id', filters.account_id)
  }

  if (filters.type && TYPES.includes(filters.type as TransactionType)) {
    query = query.eq('type', filters.type as TransactionType)
  }

  if (filters.status && Object.hasOwn(STATUS_LABEL, filters.status)) {
    query = query.eq('status', filters.status as TransactionStatus)
  }

  const { data: rawTransactions, error: transactionsError, count } = await query.range((safePageNumber - 1) * PAGE_SIZE, safePageNumber * PAGE_SIZE - 1)

  const transactions = (rawTransactions ?? []) as unknown as Transaction[]
  const transactionCount = count ?? transactions.length
  const pageCount = Math.max(1, Math.ceil(transactionCount / PAGE_SIZE))
  if (!transactionsError && safePageNumber > pageCount) redirect(transactionPageHref(pageCount, filters))
  const firstVisibleRow = transactionCount === 0 ? 0 : (safePageNumber - 1) * PAGE_SIZE + 1
  const lastVisibleRow = Math.min(safePageNumber * PAGE_SIZE, transactionCount)
  const accountNameById = new Map(accounts.map((account) => [account.id, account.name]))
  const currencyByAccountId = new Map(accounts.map((account) => [account.id, account.currency_code]))
  const walletNameById = new Map((rawWallets ?? []).map((wallet) => [wallet.id, wallet.name]))
  const categoryNameById = new Map(categories.map((category) => [category.id, category.name]))

  return (
    <div className="max-w-6xl">
      <WorkspacePageHeader guide={["Filtra por período para localizar un movimiento. Abre su detalle antes de registrar otro parecido.","Para consultar importaciones pendientes, entra al Centro de revisión."]} title="Transacciones" description="Consulta, filtra y administra todos tus movimientos desde un solo lugar." actions={<Link href="/transacciones/nueva" className="btn btn-primary">Nueva transacción</Link>} />

      <form
        method="get"
        className="panel mt-6 grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-7"
      >
        <div>
          <label htmlFor="transaction-filter-period" className="block text-xs font-medium text-ledger-muted">
            Mes y año
          </label>

          <input
            id="transaction-filter-period"
            type="month"
            name="period"
            defaultValue={selectedPeriod}
            className={`${selectClass} w-full`}
          />
        </div>

        <div>
          <label htmlFor="transaction-filter-category" className="block text-xs font-medium text-ledger-muted">
            Categoría
          </label>

          <select
            id="transaction-filter-category"
            name="category_id"
            defaultValue={filters.category_id ?? ''}
            className={`${selectClass} w-full`}
          >
            <option value="">Todas</option>

            {categories.map((c) => (
              <option
                key={c.id}
                value={c.id}
              >
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="transaction-filter-account" className="block text-xs font-medium text-ledger-muted">
            Cuenta
          </label>

          <select
            id="transaction-filter-account"
            name="account_id"
            defaultValue={filters.account_id ?? ''}
            className={`${selectClass} w-full`}
          >
            <option value="">Todas</option>

            {accounts.map((a) => (
              <option
                key={a.id}
                value={a.id}
              >
                {a.name} · {a.currency_code}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="transaction-filter-type" className="block text-xs font-medium text-ledger-muted">
            Tipo
          </label>

          <select
            id="transaction-filter-type"
            name="type"
            defaultValue={filters.type ?? ''}
            className={`${selectClass} w-full`}
          >
            <option value="">Todos</option>

            {TYPES.map((t) => (
              <option
                key={t}
                value={t}
              >
                {t}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="transaction-filter-status" className="block text-xs font-medium text-ledger-muted">
            Estado
          </label>

          <select
            id="transaction-filter-status"
            name="status"
            defaultValue={filters.status ?? ''}
            className={`${selectClass} w-full`}
          >
            <option value="">Todos</option>

            {Object.entries(STATUS_LABEL).map(
              ([value, label]) => (
                <option
                  key={value}
                  value={value}
                >
                  {label}
                </option>
              )
            )}
          </select>
        </div>

        <div className="col-span-full grid grid-cols-2 gap-2 sm:col-span-2 lg:col-span-2">
          <button type="submit" className="btn btn-primary w-full">Filtrar</button>
          <Link href="/transacciones" className="btn btn-secondary w-full">Limpiar</Link>
        </div>
      </form>

      {transactionsError && <p role="alert" className="feedback feedback-error mt-4">
        No pudimos cargar los movimientos. Revisa los filtros o vuelve a intentarlo en unos segundos.
      </p>}

      <div className="panel mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ledger-line/70 px-5 py-4">
          <div>
            <h2 className="font-serif text-xl text-ledger-text">Movimientos</h2>
            <p className="mt-1 text-sm text-ledger-muted">{transactionsError ? 'No se pudo consultar la actividad' : transactionCount > 0 ? `Mostrando ${firstVisibleRow}–${lastVisibleRow} de ${transactionCount} movimientos` : '0 movimientos encontrados'}</p>
          </div>
        </div>
        <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th className="py-2 pr-4">Fecha</th>
              <th className="py-2 pr-4">Tipo</th>
              <th className="py-2 pr-4">Categoría</th>
              <th className="py-2 pr-4">
                Cuenta / Bolsillo
              </th>
              <th className="py-2 pr-4">Descripción</th>
              <th className="py-2 pr-4 text-right">
                Monto
              </th>
              <th className="py-2 pr-4">Estado</th>
              <th className="py-2 pr-4"></th>
            </tr>
          </thead>

          <tbody>
            {!transactionsError && transactions.length === 0 && <tr>
              <td colSpan={8} className="px-5 py-12 text-center">
                <p className="text-sm font-medium text-ledger-text">No hay movimientos para estos filtros</p>
                <p className="mt-1 text-xs text-ledger-muted">Prueba con otro mes, año o combinación de filtros.</p>
              </td>
            </tr>}
            {transactions.map((t) => (
              <tr key={t.id}>
                <td className="py-2 pr-4 text-ledger-text">
                  {new Date(
                    t.occurred_at + 'T00:00:00'
                  ).toLocaleDateString('es-CO')}
                </td>

                <td className="py-2 pr-4 text-ledger-text">
                  {t.type === 'Transferencia' && t.destination_amount !== null ? 'Cambio de moneda' : t.type}
                </td>

                <td className="py-2 pr-4 text-ledger-text">
                  {t.categories?.name ?? '—'}
                  {t.destination_category_id && <div className="text-xs text-ledger-muted">Destino: {categoryNameById.get(t.destination_category_id) ?? 'Categoría'}</div>}
                </td>

                <td className="py-2 pr-4 text-ledger-text">
                  {t.accounts?.name}

                  {t.wallets?.name
                    ? ` · ${t.wallets.name}`
                    : ''}
                  {t.destination_account_id && <div className="text-xs text-ledger-muted">→ {accountNameById.get(t.destination_account_id) ?? 'Cuenta'}{t.destination_wallet_id ? ` · ${walletNameById.get(t.destination_wallet_id) ?? 'Bolsillo'}` : ''}</div>}
                </td>

                <td className="py-2 pr-4 text-ledger-muted">
                  {t.description ?? '—'}
                </td>

                <td className="py-2 pr-4 text-right text-ledger-text">
                  <span>{formatMoney(Number(t.amount), currencyByAccountId.get(t.account_id) ?? 'COP')}</span>
                  {t.destination_amount !== null && t.destination_account_id && <div className="text-xs text-ledger-muted">→ {formatMoney(Number(t.destination_amount), currencyByAccountId.get(t.destination_account_id) ?? 'COP')}</div>}
                </td>

                <td className="py-2 pr-4">
                  <span
                    className={`rounded-sm px-2 py-0.5 text-xs ${
                      t.status === 'confirmada'
                        ? 'bg-ledger-green/10 text-ledger-green'
                        : t.status === 'duplicado'
                          ? 'bg-red-100 text-red-700'
                          : t.status === 'descartada'
                            ? 'bg-black/5 text-ledger-muted'
                            : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {STATUS_LABEL[t.status]}
                  </span>
                </td>

                <td className="py-2 pr-4">
                  <a
                    href={`/transacciones/${t.id}`}
                    className="btn btn-secondary btn-sm"
                  >
                    Editar
                  </a>
                </td>
              </tr>
            ))}

          </tbody>
        </table>
        </div>
        {!transactionsError && pageCount > 1 && (
          <nav aria-label="Paginación de movimientos" className="flex flex-col gap-3 border-t border-ledger-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-ledger-muted" aria-live="polite">Página {safePageNumber} de {pageCount}</p>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              {safePageNumber > 1
                ? <Link href={transactionPageHref(safePageNumber - 1, filters)} className="btn btn-secondary btn-sm">Anterior</Link>
                : <span aria-disabled="true" className="btn btn-secondary btn-sm cursor-not-allowed opacity-50">Anterior</span>}
              {safePageNumber < pageCount
                ? <Link href={transactionPageHref(safePageNumber + 1, filters)} className="btn btn-secondary btn-sm">Siguiente</Link>
                : <span aria-disabled="true" className="btn btn-secondary btn-sm cursor-not-allowed opacity-50">Siguiente</span>}
            </div>
          </nav>
        )}
      </div>
    </div>
  )
}
