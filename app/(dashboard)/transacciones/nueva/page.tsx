import { createClient } from '@/lib/supabase/server'
import { WorkspacePageHeader } from '@/components/ui/WorkspacePageHeader'
import { getExpenseLocationStatusesWithYield } from '@/lib/data/expense-location-status'
import { todayInBogota, yearMonthToDate } from '@/lib/date-utils'
import { getDailyCopReferenceRates } from '@/lib/finance/exchange-rates'
import { CategoryCreator } from '@/components/categories/CategoryCreator'
import { NuevaTransaccionForm } from './NuevaTransaccionForm'
import { loadSuggestions } from '@/lib/categorization/load'

export default async function NuevaTransaccionPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; category_error?: string; success?: string; occurred_at?: string; description?: string; amount?: string; type?: string; purchase_draft_id?: string; account_id?: string; wallet_id?: string; recurring_obligation_id?: string; recurring_due_date?: string; guide?: string }>
}) {
  const { error, category_error, success, occurred_at, description, amount, type, purchase_draft_id, account_id, wallet_id, recurring_obligation_id, recurring_due_date, guide } = await searchParams
  const supabase = await createClient()
  const today = todayInBogota()
  const defaultOccurredAt = occurred_at || today
  const currentPeriodMonth = yearMonthToDate(today.slice(0, 7))
  const categoryReturnParams = new URLSearchParams()
  if (guide === '1') categoryReturnParams.set('guide', '1')
  if (purchase_draft_id) categoryReturnParams.set('purchase_draft_id', purchase_draft_id)
  if (type === 'Ingreso' || type === 'Gasto' || type === 'Transferencia' || type === 'Inversion') categoryReturnParams.set('type', type)
  if (account_id) categoryReturnParams.set('account_id', account_id)
  if (wallet_id) categoryReturnParams.set('wallet_id', wallet_id)
  const categoryReturnQuery = categoryReturnParams.toString()

  const [{ data: categories, error: categoriesError }, { data: accounts, error: accountsError }, { data: wallets, error: walletsError }, { data: draft, error: draftError }, locationStatuses] = await Promise.all([
    supabase.from('categories').select('id, name').eq('is_active', true).order('name'),
    supabase.from('accounts').select('id, name, category_id, has_wallets, currency_code').eq('is_active', true).order('name'),
    supabase.from('wallets').select('id, name, account_id, category_id').eq('is_active', true).order('name'),
    purchase_draft_id ? supabase.from('shopping_purchase_drafts').select('id, description, status, shopping_purchase_draft_lines(quantity, actual_unit_price)').eq('id', purchase_draft_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
    getExpenseLocationStatusesWithYield(supabase, currentPeriodMonth),
  ])
  if (categoriesError || accountsError || walletsError || draftError) throw new Error('Transaction form data could not be loaded')
  const draftTotal = (draft?.shopping_purchase_draft_lines ?? []).reduce((total: number, line: { quantity: number; actual_unit_price: number }) => total + line.quantity * line.actual_unit_price, 0)
  const initialCopRates = await getDailyCopReferenceRates((accounts ?? []).map((account) => account.currency_code), defaultOccurredAt)
  const { patterns } = await loadSuggestions()

  if (purchase_draft_id && (!draft || draft.status !== 'borrador' || draftTotal <= 0)) {
    return <div className="max-w-2xl"><p className="rounded-sm border border-red-200 bg-red-50 p-3 text-sm text-red-700">El borrador de compra no está disponible.</p></div>
  }

  return (
    <div className="max-w-2xl">
      <WorkspacePageHeader guide={["Escribe una descripción concreta, como «Pollo para el almuerzo». Tras dos registros iguales en el mismo destino, puedes recibir una sugerencia opcional.","En gastos, elige una cuenta o bolsillo con presupuesto. Para transferir, revisa ambos destinos y los valores en cada moneda.","Comprueba la fecha y el monto antes de confirmar. Puedes pausar las propuestas en Centro de revisión → Sugerencias."]} title="Nueva transacción" description="Registra un movimiento y asígnalo a la cuenta o bolsillo correspondiente." />
      {recurring_obligation_id && <p className="mt-4 rounded-xl border border-ledger-green/25 bg-ledger-green/5 p-4 text-sm leading-6">Estás registrando un pago recurrente. Revisa el valor, la fecha, la cuenta y la categoría antes de confirmar. El compromiso solo aparecerá como pagado después de guardar este gasto.</p>}
      {category_error && <p role="alert" className="feedback feedback-error mt-4">{decodeURIComponent(category_error)}</p>}
      {success && <p role="status" className="feedback feedback-success mt-4">{decodeURIComponent(success)}</p>}
      {draft && <p className="mt-4 rounded-sm border border-ledger-green/20 bg-ledger-green/5 p-3 text-sm">Compra consolidada: <strong>${draftTotal.toFixed(2)}</strong>. Solo se confirmará con los precios reales seleccionados.</p>}
      {(categories ?? []).length === 0 && (
        <section aria-labelledby="create-category-title" className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h2 id="create-category-title" className="font-serif text-xl text-ledger-text">Crea una categoría antes de registrar</h2>
          <CategoryCreator redirectTo={categoryReturnQuery ? `/transacciones/nueva?${categoryReturnQuery}` : '/transacciones/nueva'} />
        </section>
      )}
      <NuevaTransaccionForm
        categories={categories ?? []}
        accounts={accounts ?? []}
        wallets={wallets ?? []}
        error={error}
        initialType={purchase_draft_id || recurring_obligation_id ? 'Gasto' : type === 'Ingreso' || type === 'Gasto' || type === 'Transferencia' || type === 'Inversion' ? type : 'Gasto'}
        initialAccountId={account_id}
        initialWalletId={wallet_id}
        recurringObligationId={recurring_obligation_id}
        recurringDueDate={recurring_due_date}
        currentPeriodMonth={currentPeriodMonth}
        locationStatuses={locationStatuses}
        purchaseDraftId={purchase_draft_id}
        initialCopRates={initialCopRates}
        destinationPatterns={patterns.filter(p => !p.hidden || p.ambiguous)}
        guided={guide === '1'}
        initialValues={{ occurredAt: defaultOccurredAt, description: draft?.description ?? description, amount: draft ? String(draftTotal) : amount }}
      />
    </div>
  )
}
