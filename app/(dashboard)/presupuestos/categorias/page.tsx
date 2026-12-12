import { createClient } from '@/lib/supabase/server'
import { WorkspacePageHeader } from '@/components/ui/WorkspacePageHeader'
import { getMonthSummary } from '@/lib/data/dashboard'
import { updateCategoryBudgetThreshold } from '@/lib/actions/budgets'
import { currentYearMonth, yearMonthToDate } from '@/lib/date-utils'
import { MonthSelector } from '@/components/MonthSelector'
import { getCategoryLocationBudgets } from '@/lib/data/category-location-budgets'
import { shouldShowCategoryInCurrency } from '@/lib/data/category-currency-visibility'
import { formatMoney } from '@/lib/finance/currency'
import { CategoryCreator, CategoryDescriptionEditor } from '@/components/categories/CategoryCreator'

const inputClass = 'input mt-1 w-20'

export default async function PresupuestoCategoriasPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; error?: string; success?: string }>
}) {
  const { month, error, success } = await searchParams
  const yearMonth = month ?? currentYearMonth()
  const periodMonth = yearMonthToDate(yearMonth)

  const supabase = await createClient()
  const [{ data: categories, error: categoriesError }, { data: budgets, error: budgetsError }, { data: accounts, error: accountsError }] = await Promise.all([
    supabase.from('categories').select('id, name, description, is_active').order('name'),
    supabase.from('category_budgets').select('category_id, alert_threshold_percent').eq('period_month', periodMonth),
    supabase.from('accounts').select('currency_code'),
  ])
  if (categoriesError || budgetsError || accountsError) throw new Error('Category budgets could not be loaded')
  const currencies = Array.from(new Set(['COP', ...(accounts ?? []).map((account) => account.currency_code)]))
  const allocations = await Promise.all(currencies.map(async (currency) => {
    const summaryPromise = getMonthSummary(supabase, periodMonth, currency)
    return [currency, await getCategoryLocationBudgets(supabase, periodMonth, summaryPromise, currency)] as const
  }))
  const locationBudgetsByCurrency = new Map(allocations)
  const categoryCurrencyAllocations = currencies.flatMap((currency) => Array.from(locationBudgetsByCurrency.get(currency)?.keys() ?? []).map((categoryId) => ({ categoryId, currency })))
  const visibleEntries = currencies.flatMap((currency) => (categories ?? [])
    .filter((category) => shouldShowCategoryInCurrency(category.id, currency, category.is_active, categoryCurrencyAllocations))
    .map((category) => ({ category, currency, allocation: locationBudgetsByCurrency.get(currency)?.get(category.id) })))
  const budgetByCategory = new Map((budgets ?? []).map((b) => [b.category_id, b]))

  return (
    <div className="max-w-6xl">
      <WorkspacePageHeader guide={["Crea una categoría según el uso del dinero, por ejemplo, Mercado. Asígnala al registrar un ingreso.","Consulta el disponible del mes por moneda. Las transferencias y los rendimientos pueden cambiarlo incluso sin gastos nuevos."]}
        title="Presupuesto por categoría"
        description="El disponible se suma desde las cuentas y bolsillos asignados a esta categoría; no crea un segundo saldo."
        context={<><span>Consulta el desempeño de cada categoría.</span><MonthSelector yearMonth={yearMonth} basePath="/presupuestos/categorias" label="Mes del presupuesto" /></>}
      />
      {error && <p role="alert" className="feedback feedback-error mb-5">{decodeURIComponent(error)}</p>}
      {success && <p role="status" className="feedback feedback-success mb-5">{decodeURIComponent(success)}</p>}
      <details open={(categories ?? []).filter((category) => category.is_active).length === 0} className="surface-card mb-7 p-5 sm:p-6">
          <summary className="cursor-pointer font-serif text-xl text-ledger-text">
            {(categories ?? []).filter((category) => category.is_active).length === 0 ? 'Crea tu primera categoría' : 'Crear otra categoría'}
          </summary>
          <CategoryCreator existingNames={(categories ?? []).map((category) => category.name)} redirectTo={`/presupuestos/categorias?month=${yearMonth}`} />
      </details>

      <div className="surface-card mt-7 overflow-hidden">
        <div className="grid divide-y divide-black/5 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <SummaryCard label="Categorías" value={(categories ?? []).filter((category) => category.is_active).length.toString()} detail="activas" />
          <SummaryCard label="Con presupuesto" value={visibleEntries.filter((item) => (item.allocation?.budget ?? 0) > 0).length.toString()} detail="categoría y moneda este mes" />
          <SummaryCard label="Con alertas" value={visibleEntries.filter((item) => budgetByCategory.get(item.category.id)?.alert_threshold_percent !== null && budgetByCategory.has(item.category.id)).length.toString()} detail="configuradas" />
        </div>
      </div>

      <div className="mt-7 grid gap-4 lg:grid-cols-2">
        {visibleEntries.map(({ category, currency, allocation }) => {
          const budget = budgetByCategory.get(category.id)
          const assigned = allocation?.assigned ?? 0
          const rollover = allocation?.rollover ?? 0
          const totalBudget = allocation?.budget ?? 0
          const spent = allocation?.spent ?? 0
          const remaining = allocation?.available ?? 0
          const threshold = budget?.alert_threshold_percent ? Number(budget.alert_threshold_percent) : undefined
          const usagePercent = totalBudget > 0 ? (spent / totalBudget) * 100 : 0
          const progressPercent = Math.max(0, Math.min(usagePercent, 100))
          const isOverBudget = remaining < 0
          const isOverThreshold = !isOverBudget && threshold !== undefined && totalBudget > 0 && usagePercent >= threshold

          return (
            <div id={`categoria-${category.id}-${currency.toLowerCase()}`} key={`${category.id}:${currency}`} className="surface-card scroll-mt-28 overflow-hidden">
              <div className="flex items-start justify-between gap-4 border-b border-ledger-line/70 bg-ledger-paper/30 p-5">
                <div>
                  <h2 className="text-base font-semibold text-ledger-text">{category.name} <span className="text-xs font-medium text-ledger-muted">· {currency}</span>{!category.is_active && <span className="ml-2 text-xs font-normal text-ledger-muted">Archivada</span>}</h2>
                  <p className="mt-1 text-xs text-ledger-muted">{allocation?.locations ? `${allocation.locations} cuenta(s) o bolsillo(s) · ${usagePercent.toFixed(0)}% utilizado` : 'Sin cuenta o bolsillo asociado'}</p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-medium text-ledger-muted">Disponible</p>
                  <p className={`mt-0.5 text-lg font-semibold tabular-nums ${remaining >= 0 ? 'text-ledger-green' : 'text-red-700'}`}>{formatMoney(remaining, currency)}</p>
                </div>
              </div>
              <div className="p-5">
                <p className="text-sm leading-6 text-ledger-muted">{category.description ?? 'Aún no has definido para qué usarás esta categoría.'}</p>
                <CategoryDescriptionEditor categoryId={category.id} description={category.description} redirectTo={`/presupuestos/categorias?month=${yearMonth}`} />
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-ledger-line/60" role="progressbar" aria-label={`Uso del presupuesto de ${category.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent}>
                  <div
                    className={`h-full rounded-full ${isOverBudget ? 'bg-red-700' : isOverThreshold ? 'bg-amber-500' : 'bg-ledger-green'}`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <dl className="mt-4 grid gap-x-5 sm:grid-cols-3">
                  <Metric label="Asignado este mes" value={assigned} currency={currency} />
                  <Metric label={rollover < 0 ? 'Déficit anterior' : 'Sobrante anterior'} value={rollover} negative={rollover < 0} currency={currency} />
                  <Metric label="Gastos confirmados" value={spent} currency={currency} />
                </dl>
              {isOverBudget && <p className="mt-2 text-xs text-red-700">Superaste el presupuesto de esta categoría.</p>}
              {isOverThreshold && <p className="mt-2 text-xs text-amber-700">Cruzaste el umbral de alerta ({threshold}%).</p>}
              {totalBudget === 0 && <p className="mt-2 text-xs text-ledger-muted">Sin presupuesto ni sobrante para esta categoría este mes.</p>}

              <details className="mt-3 border-t border-ledger-line/70 pt-3">
                <summary className="cursor-pointer text-xs font-medium text-ledger-text underline decoration-ledger-line underline-offset-4">Ver movimientos del disponible</summary>
                <p className="mt-2 text-xs leading-5 text-ledger-muted">El disponible refleja el presupuesto y el sobrante anterior, los movimientos de ahorro y transferencias, el rendimiento estimado y los gastos confirmados.</p>
                <dl className="mt-2 grid gap-x-5 sm:grid-cols-3">
                  <Metric label="Ahorro neto" value={allocation?.savingsNet ?? 0} currency={currency} />
                  <Metric label="Transferencias netas" value={allocation?.transferMovement ?? 0} currency={currency} />
                  <Metric label="Rendimiento estimado" value={allocation?.yieldAmount ?? 0} positive currency={currency} />
                </dl>
              </details>

              <form action={updateCategoryBudgetThreshold} className="mt-5 flex flex-wrap items-end justify-between gap-3 border-t border-black/5 pt-4">
                <input type="hidden" name="category_id" value={category.id} />
                <input type="hidden" name="period_month" value={periodMonth} />
                <div>
                  <label className="text-xs text-ledger-muted">Alerta al gastar (%)</label>
                  <input type="number" name="alert_threshold_percent" min="0" max="100" step="1" defaultValue={budget?.alert_threshold_percent ?? 80} className={inputClass} />
                </div>
                <button type="submit" className="btn btn-primary btn-sm">Guardar alerta</button>
              </form>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function SummaryCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="p-5 sm:p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ledger-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-ledger-text">{value}</p>
      <p className="mt-1 text-xs text-ledger-muted">{detail}</p>
    </div>
  )
}

function Metric({ label, value, positive = false, negative = false, currency }: { label: string; value: number; positive?: boolean; negative?: boolean; currency: string }) {
  return <div className="min-w-0 border-t border-ledger-line/70 py-2.5 text-xs">
    <dt className="text-ledger-muted">{label}</dt>
    <dd className={`mt-1 break-words font-semibold tabular-nums ${positive ? 'text-ledger-green' : negative ? 'text-red-700' : 'text-ledger-text'}`}>{formatMoney(value, currency)}</dd>
  </div>
}
