import { createClient } from '@/lib/supabase/server'
import { WorkspacePageHeader } from '@/components/ui/WorkspacePageHeader'
import { ReviewCenterTabs } from '@/components/ReviewCenterTabs'
import { ReviewCard } from './ReviewCard'
import { resolveDuplicate } from '@/lib/actions/review'
import { RolloverReviewCard } from './RolloverReviewCard'
import { TelegramLinking } from '@/components/settings/TelegramLinking'
import { getTelegramStatus } from '@/lib/actions/telegram-status'
import { currentYearMonth, yearMonthToDate } from '@/lib/date-utils'
import { getMonthLocationCategories } from '@/lib/data/category-location-budgets'

// Keep this shape aligned with the transaction props used by ReviewCard.
interface PendingTransaction {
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

interface DuplicateTransaction {
  id: string
  occurred_at: string
  description: string | null
  amount: number
  external_reference: string | null
}

interface DuplicateMatch {
  id: string
  occurred_at: string
  description: string | null
  amount: number
}

interface Category {
  id: string
  name: string
}

interface Account {
  id: string
  name: string
  has_wallets: boolean
  category_id: string | null
  currency_code: string
}

interface Wallet {
  id: string
  name: string
  account_id: string
  category_id: string | null
}

const reviewErrors: Record<string, string> = {
  invalid: 'Revisa la fecha, el monto, la categoría y la cuenta antes de confirmar.',
  unavailable: 'Este movimiento ya no está pendiente de revisión. Actualiza la página.',
  unsupported: 'Este comprobante no se puede confirmar como gasto o ingreso desde aquí.',
  location: 'La cuenta, el bolsillo o la categoría ya no están disponibles. Vuelve a seleccionarlos.',
  category: 'La categoría debe coincidir con la asignada a la cuenta o al bolsillo.',
  save: 'No pudimos confirmar el movimiento. Revisa que la cuenta o bolsillo tenga un presupuesto disponible e inténtalo de nuevo.',
  processing: 'El comprobante sigue en revisión. Completa los datos manualmente.',
}

export default async function RevisionPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error: errorCode } = await searchParams
  const reviewError = errorCode ? reviewErrors[errorCode] : undefined
  const supabase = await createClient()
  const currentMonth = yearMonthToDate(currentYearMonth())

  const [
    { data: rawPendientes, error: pendingError },
    { data: rawDuplicados, error: duplicatesError },
    { data: rawCategories, error: categoriesError },
    { data: rawAccounts, error: accountsError },
    { data: rawWallets, error: walletsError },
    { data: rawRollovers, error: rolloversError },
  ] = await Promise.all([
    supabase
      .from('transactions')
      .select(
        'id, occurred_at, description, amount, type, category_id, account_id, wallet_id, ai_confidence, source, raw_data'
      )
      .eq('status', 'pendiente_revision')
      .order('ai_confidence', { ascending: true, nullsFirst: false }),

    supabase
      .from('transactions')
      .select('id, occurred_at, description, amount, external_reference')
      .eq('status', 'duplicado'),

    supabase
      .from('categories')
      .select('id, name')
      .eq('is_active', true)
      .order('name'),

    supabase
      .from('accounts')
      .select('id, name, has_wallets, category_id, currency_code')
      .eq('is_active', true)
      .eq('currency_code', 'COP')
      .order('name'),

    supabase
      .from('wallets')
      .select('id, name, account_id, category_id')
      .eq('is_active', true)
      .order('name'),

    supabase
      .from('budget_rollover_reviews')
      .select('id, amount, target_period_month, category_id, status, account_id, wallet_id')
      .eq('target_period_month', currentMonth)
      .order('target_period_month', { ascending: false }),
  ])
  if (pendingError || duplicatesError || categoriesError || accountsError || walletsError || rolloversError) throw new Error('Review queue could not be loaded')

  const telegramStatus = await getTelegramStatus()

  // Adapt database rows to the review component shapes.
  const pendientes = (rawPendientes ?? []) as unknown as PendingTransaction[]
  const duplicados = (rawDuplicados ?? []) as unknown as DuplicateTransaction[]
  const categories = (rawCategories ?? []) as unknown as Category[]
  const accounts = (rawAccounts ?? []) as unknown as Account[]
  const wallets = (rawWallets ?? []) as unknown as Wallet[]
  const pendingMonths = Array.from(new Set(pendientes.map((transaction) => yearMonthToDate(transaction.occurred_at.slice(0, 7)))))
  const monthlyCategoryRows = await Promise.all(pendingMonths.map(async (periodMonth) => {
    const categoriesByLocation = await getMonthLocationCategories(supabase, periodMonth)
    return [periodMonth, categoriesByLocation] as const
  }))
  const categoryByPeriodAndLocation = new Map(monthlyCategoryRows)
  const rollovers = (rawRollovers ?? []) as Array<{
    id: string
    amount: number
    target_period_month: string
    category_id: string | null
    status: string
    account_id: string | null
    wallet_id: string | null
  }>
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]))
  const walletNames = new Map(wallets.map((wallet) => [wallet.id, wallet.name]))
  const pendingRollovers = rollovers.filter((rollover) => rollover.status === 'pending' && Number(rollover.amount) !== 0)
  const assignedRollovers = rollovers.filter((rollover) => rollover.status === 'assigned' && Number(rollover.amount) !== 0)

  const duplicadosConMatch = await Promise.all(
    duplicados.map(async (dup) => {
      if (!dup.external_reference) {
        return {
          ...dup,
          match: null as DuplicateMatch | null,
        }
      }

      const { data: rawMatch, error: matchError } = await supabase
        .from('transactions')
        .select('id, occurred_at, description, amount')
        .eq('external_reference', dup.external_reference)
        .neq('id', dup.id)
        .eq('status', 'confirmada')
        .maybeSingle()

      if (matchError) throw new Error('Duplicate match could not be loaded')

      const match = rawMatch as unknown as DuplicateMatch | null

      return {
        ...dup,
        match,
      }
    })
  )

  return (
    <div className="space-y-6">
      <WorkspacePageHeader guide={["Abre cada pendiente y compara el valor, la fecha y el destino con el comprobante.","Corrige los datos antes de confirmar. Si ya registraste el movimiento, evita confirmarlo dos veces. Solo los confirmados afectan tus cifras."]} title="Centro de revisión" description="Revisa tus movimientos y administra las herramientas que te ayudan a organizarlos." context={`${pendientes.length + pendingRollovers.length + duplicadosConMatch.length} por atender`} />
      <ReviewCenterTabs current="/revision" />

      {reviewError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800">{reviewError}</p>}

      <details open={pendientes.length > 0} className="panel overflow-hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-4 sm:p-5 [&::-webkit-details-marker]:hidden">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ledger-green">Centro de actividad</p>
            <h2 className="mt-1 font-serif text-xl text-ledger-text">Movimientos</h2>
            <p className="mt-1 text-sm text-ledger-muted">Revisa los movimientos que necesitan tu decisión.</p>
          </div>
          <span className="rounded-full bg-ledger-green/10 px-3 py-1 text-sm font-medium text-ledger-green">
            {pendientes.length} pendientes
          </span>
        </summary>
        <div className="border-t border-black/10 bg-white/40 p-4 sm:p-5">
          <div className="overflow-hidden rounded-2xl border border-black/10 bg-white">
            <div className="flex items-center justify-between gap-3 border-b border-black/5 px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold text-ledger-text">Movimientos pendientes</h3>
                <p className="mt-1 text-xs text-ledger-muted">Confirma los datos antes de incorporarlos.</p>
              </div>
              <span className="rounded-full bg-ledger-green/10 px-2.5 py-1 text-xs font-medium text-ledger-green">{pendientes.length}</span>
            </div>
            <div className="space-y-3 bg-black/[0.015] p-3">
              {pendientes.map((t) => (
                <ReviewCard
                  key={t.id}
                  transaction={t}
                  categories={categories}
                  accounts={accounts}
                  wallets={wallets}
                  periodMonth={yearMonthToDate(t.occurred_at.slice(0, 7))}
                  monthlyCategories={Array.from(categoryByPeriodAndLocation.get(yearMonthToDate(t.occurred_at.slice(0, 7)))?.entries() ?? [])}
                />
              ))}

              {pendientes.length === 0 && (
                <p className="rounded-lg border border-dashed border-black/10 p-4 text-sm text-ledger-muted">
                  No hay transacciones pendientes de revisión.
                </p>
              )}
            </div>
          </div>
        </div>
      </details>

      <details className="panel overflow-hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 sm:p-5 [&::-webkit-details-marker]:hidden">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-700">Presupuesto arrastrado</p>
            <h2 className="mt-1 font-serif text-xl text-ledger-text">Saldos anteriores</h2>
            <p className="mt-1 text-sm text-ledger-muted">Revisa los sobrantes y déficits que pasan al mes siguiente.</p>
          </div>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-700">
            {pendingRollovers.length + assignedRollovers.length} registros
          </span>
        </summary>
        <div className="space-y-3 border-t border-black/10 bg-white/40 p-4 sm:p-5">
          <details open={pendingRollovers.length > 0} className="overflow-hidden rounded-2xl border border-amber-200/70 bg-white">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
              <div>
                <p className="text-sm font-semibold text-ledger-text">Por asignar</p>
                <p className="mt-1 text-xs text-ledger-muted">Asigna una categoría a cada saldo pendiente del mes.</p>
              </div>
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-700">{pendingRollovers.length}</span>
            </summary>
            <div className="space-y-3 border-t border-amber-200/60 bg-amber-50/30 p-3">
              {pendingRollovers.map((rollover) => (
                <RolloverReviewCard
                  key={rollover.id}
                  review={{
                    ...rollover,
                    account_name: accountNames.get(rollover.account_id ?? '') ?? 'Cuenta',
                    wallet_name: rollover.wallet_id ? walletNames.get(rollover.wallet_id) ?? null : null,
                  }}
                  categories={categories}
                />
              ))}
              {pendingRollovers.length === 0 && (
                <p className="rounded-lg border border-dashed border-amber-200 p-4 text-sm text-ledger-muted">No hay saldos pendientes de asignación.</p>
              )}
            </div>
          </details>

          <details className="overflow-hidden rounded-2xl border border-ledger-green/20 bg-white">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
              <div>
                <p className="text-sm font-semibold text-ledger-text">Asignados</p>
                <p className="mt-1 text-xs text-ledger-muted">Puedes actualizar estas asignaciones cuando lo necesites.</p>
              </div>
              <span className="rounded-full bg-ledger-green/10 px-2.5 py-1 text-xs font-medium text-ledger-green">{assignedRollovers.length}</span>
            </summary>
            <div className="space-y-3 border-t border-ledger-green/10 bg-ledger-green/[0.03] p-3">
              {assignedRollovers.map((rollover) => (
                <RolloverReviewCard
                  key={rollover.id}
                  review={{
                    ...rollover,
                    account_name: accountNames.get(rollover.account_id ?? '') ?? 'Cuenta',
                    wallet_name: rollover.wallet_id ? walletNames.get(rollover.wallet_id) ?? null : null,
                  }}
                  categories={categories}
                />
              ))}
              {assignedRollovers.length === 0 && (
                <p className="rounded-lg border border-dashed border-ledger-green/20 p-4 text-sm text-ledger-muted">No hay saldos anteriores asignados en el mes actual.</p>
              )}
            </div>
          </details>
        </div>
      </details>

      <details className="panel overflow-hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 sm:p-5 [&::-webkit-details-marker]:hidden">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-700">Control de calidad</p>
            <h2 className="mt-1 font-serif text-xl text-ledger-text">Duplicados</h2>
            <p className="mt-1 text-sm text-ledger-muted">Compara y decide si cada movimiento debe conservarse.</p>
          </div>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-700">{duplicadosConMatch.length} por verificar</span>
        </summary>
        <div className="space-y-3 border-t border-black/10 bg-white/40 p-4 sm:p-5">
          <div className="rounded-2xl border border-amber-200/70 bg-amber-50/30 p-3">
            <div className="mb-3 flex items-center justify-between gap-3 px-1">
              <div>
                <h3 className="text-sm font-semibold text-ledger-text">Movimientos por verificar</h3>
                <p className="mt-1 text-xs text-ledger-muted">Revisa la coincidencia antes de confirmar o descartar.</p>
              </div>
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-700">{duplicadosConMatch.length}</span>
            </div>
          {duplicadosConMatch.map((t) => (
            <div
              key={t.id}
              className="rounded-xl border border-amber-200 bg-amber-50/70 p-4"
            >
              <p className="text-sm text-ledger-text">
                {new Date(
                  t.occurred_at + 'T00:00:00'
                ).toLocaleDateString('es-CO')}{' '}
                · {t.description ?? '—'} ·{' '}
                {Number(t.amount).toLocaleString('es-CO')}
              </p>

              {t.match && (
                <p className="mt-1 text-xs text-ledger-muted">
                  Coincide con:{' '}
                  {new Date(
                    t.match.occurred_at + 'T00:00:00'
                  ).toLocaleDateString('es-CO')}{' '}
                  · {t.match.description ?? '—'} ·{' '}
                  {Number(t.match.amount).toLocaleString('es-CO')}
                </p>
              )}

              <div className="mt-3 flex gap-2">
                <form action={resolveDuplicate}>
                  <input type="hidden" name="id" value={t.id} />

                  <input
                    type="hidden"
                    name="matched_transaction_id"
                    value={t.match?.id ?? ''}
                  />

                  <input
                    type="hidden"
                    name="was_duplicate"
                    value="true"
                  />

                  <button
                    type="submit"
                    className="btn btn-danger btn-sm"
                  >
                    Sí, es duplicado
                  </button>
                </form>

                <form action={resolveDuplicate}>
                  <input type="hidden" name="id" value={t.id} />

                  <input
                    type="hidden"
                    name="matched_transaction_id"
                    value={t.match?.id ?? ''}
                  />

                  <input
                    type="hidden"
                    name="was_duplicate"
                    value="false"
                  />

                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                  >
                    No, es válida
                  </button>
                </form>
              </div>
            </div>
          ))}

          {duplicadosConMatch.length === 0 && (
            <p className="rounded-lg border border-dashed border-black/10 p-4 text-sm text-ledger-muted">
              No hay duplicados por revisar.
            </p>
          )}
          </div>
        </div>
      </details>

      <details open={!telegramStatus.linkedAt} className="panel overflow-hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-4 sm:p-5 [&::-webkit-details-marker]:hidden">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ledger-green">Captura por chat</p>
            <h2 className="mt-1 font-serif text-xl text-ledger-text">Telegram</h2>
            <p className="mt-1 text-sm text-ledger-muted">La captura por Telegram está deshabilitada mientras se completan las verificaciones de privacidad y confiabilidad.</p>
          </div>
          <span className={telegramStatus.linkedAt
            ? 'rounded-full bg-ledger-green/10 px-3 py-1 text-sm font-medium text-ledger-green'
            : 'rounded-full border border-ledger-line px-3 py-1 text-sm text-ledger-muted'}>
            {telegramStatus.linkedAt ? 'Vinculado' : 'Sin vincular'}
          </span>
        </summary>
        <div className="border-t border-black/10 bg-white/40 p-4 sm:p-5">
          <TelegramLinking
            linkedAt={telegramStatus.linkedAt}
            configured={telegramStatus.configured}
            linkingEnabled={telegramStatus.linkingEnabled}
            captureEnabled={telegramStatus.captureEnabled}
            consentVersion={telegramStatus.consentVersion}
          />
        </div>
      </details>
    </div>
  )
}
