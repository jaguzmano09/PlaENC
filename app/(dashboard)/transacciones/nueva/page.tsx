import { createClient } from '@/lib/supabase/server'
import { getExpenseLocationStatusesWithYield } from '@/lib/data/expense-location-status'
import { todayInBogota, yearMonthToDate } from '@/lib/date-utils'
import { getDailyCopReferenceRates } from '@/lib/finance/exchange-rates'
import { createCategory } from '@/lib/actions/rules'
import { NuevaTransaccionForm } from './NuevaTransaccionForm'

export default async function NuevaTransaccionPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; category_error?: string; success?: string; occurred_at?: string; description?: string; amount?: string; purchase_draft_id?: string }>
}) {
  const { error, category_error, success, occurred_at, description, amount, purchase_draft_id } = await searchParams
  const supabase = await createClient()
  const today = todayInBogota()
  const defaultOccurredAt = occurred_at || today
  const currentPeriodMonth = yearMonthToDate(today.slice(0, 7))

  const [{ data: categories }, { data: accounts }, { data: wallets }, { data: draft }, locationStatuses] = await Promise.all([
    supabase.from('categories').select('id, name').eq('is_active', true).order('name'),
    supabase.from('accounts').select('id, name, category_id, has_wallets, currency_code').eq('is_active', true).order('name'),
    supabase.from('wallets').select('id, name, account_id, category_id').eq('is_active', true).order('name'),
    purchase_draft_id ? supabase.from('shopping_purchase_drafts').select('id, description, status, shopping_purchase_draft_lines(quantity, actual_unit_price)').eq('id', purchase_draft_id).maybeSingle() : Promise.resolve({ data: null }),
    getExpenseLocationStatusesWithYield(supabase, currentPeriodMonth),
  ])
  const draftTotal = (draft?.shopping_purchase_draft_lines ?? []).reduce((total: number, line: { quantity: number; actual_unit_price: number }) => total + line.quantity * line.actual_unit_price, 0)
  const initialCopRates = await getDailyCopReferenceRates((accounts ?? []).map((account) => account.currency_code), defaultOccurredAt)

  if (purchase_draft_id && (!draft || draft.status !== 'borrador' || draftTotal <= 0)) {
    return <div className="max-w-2xl"><p className="rounded-sm border border-red-200 bg-red-50 p-3 text-sm text-red-700">El borrador de compra no está disponible.</p></div>
  }

  return (
    <div className="max-w-2xl">
      <header className="border-b border-black/10 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ledger-green">Registro financiero</p>
        <h1 className="mt-2 font-serif text-3xl text-ledger-text sm:text-4xl">Nueva transacción</h1>
        <p className="mt-1 text-sm text-ledger-muted">Registra un movimiento y asígnalo a la cuenta o bolsillo correspondiente.</p>
      </header>
      {category_error && <p role="alert" className="feedback feedback-error mt-4">{decodeURIComponent(category_error)}</p>}
      {success && <p role="status" className="feedback feedback-success mt-4">{decodeURIComponent(success)}</p>}
      {draft && <p className="mt-4 rounded-sm border border-ledger-green/20 bg-ledger-green/5 p-3 text-sm">Compra consolidada: <strong>${draftTotal.toFixed(2)}</strong>. Solo se confirmará con los precios reales seleccionados.</p>}
      {(categories ?? []).length === 0 && (
        <section aria-labelledby="create-category-title" className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h2 id="create-category-title" className="font-serif text-xl text-ledger-text">Crea una categoría antes de registrar</h2>
          <p className="mt-1 text-sm leading-6 text-ledger-muted">Las categorías permiten financiar una cuenta o bolsillo y controlar sus gastos.</p>
          <form action={createCategory} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label htmlFor="new-category-name" className="text-xs font-medium text-ledger-muted">Nombre de la categoría</label>
              <input id="new-category-name" name="name" required maxLength={80} autoComplete="off" className="input mt-1 w-full" placeholder="Ej. Mercado" />
            </div>
            <input type="hidden" name="redirect_to" value={purchase_draft_id ? `/transacciones/nueva?purchase_draft_id=${encodeURIComponent(purchase_draft_id)}` : '/transacciones/nueva'} />
            <button type="submit" className="btn btn-primary shrink-0">Crear categoría</button>
          </form>
        </section>
      )}
      <NuevaTransaccionForm
        categories={categories ?? []}
        accounts={accounts ?? []}
        wallets={wallets ?? []}
        error={error}
        currentPeriodMonth={currentPeriodMonth}
        locationStatuses={locationStatuses}
        purchaseDraftId={purchase_draft_id}
        initialCopRates={initialCopRates}
        initialValues={{ occurredAt: defaultOccurredAt, description: draft?.description ?? description, amount: draft ? String(draftTotal) : amount }}
      />
    </div>
  )
}
