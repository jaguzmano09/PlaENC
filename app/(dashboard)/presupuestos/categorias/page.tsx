import { createClient } from '@/lib/supabase/server'
import { getMonthSummary } from '@/lib/data/dashboard'
import { updateCategoryBudgetThreshold } from '@/lib/actions/budgets'
import { currentYearMonth, yearMonthToDate } from '@/lib/date-utils'
import { MonthSelector } from '@/components/MonthSelector'
import { getCategoryLocationBudgets } from '@/lib/data/category-location-budgets'
import { formatMoney } from '@/lib/finance/currency'
import { createCategory } from '@/lib/actions/rules'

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
  const [{ data: categories }, { data: budgets }, { data: accounts }] = await Promise.all([
    supabase.from('categories').select('id, name, is_active').order('name'),
    supabase.from('category_budgets').select('category_id, alert_threshold_percent').eq('period_month', periodMonth),
    supabase.from('accounts').select('currency_code'),
  ])
  const currencies = Array.from(new Set(['COP', ...(accounts ?? []).map((account) => account.currency_code)]))
  const allocations = await Promise.all(currencies.map(async (currency) => {
    const summaryPromise = getMonthSummary(supabase, periodMonth, currency)
    return [currency, await getCategoryLocationBudgets(supabase, periodMonth, summaryPromise, currency)] as const
  }))
  const locationBudgetsByCurrency = new Map(allocations)
  const visibleEntries = currencies.flatMap((currency) => (categories ?? [])
    .filter((category) => locationBudgetsByCurrency.get(currency)?.has(category.id) || (currency === 'COP' && category.is_active))
    .map((category) => ({ category, currency, allocation: locationBudgetsByCurrency.get(currency)?.get(category.id) })))
  const budgetByCategory = new Map((budgets ?? []).map((b) => [b.category_id, b]))

  return (
    <div className="max-w-6xl">
      <details open={(categories ?? []).filter((category) => category.is_active).length === 0} className="mb-7 rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
          <summary className="cursor-pointer font-serif text-xl text-ledger-text">
            {(categories ?? []).filter((category) => category.is_active).length === 0 ? 'Crea tu primera categoría' : 'Crear otra categoría'}
          </summary>
          <p className="mt-1 text-sm leading-6 text-ledger-muted">Las categorías permiten asignar ingresos y habilitar gastos en sus cuentas o bolsillos.</p>
          <form action={createCategory} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label htmlFor="first-category-name" className="text-xs font-medium text-ledger-muted">Nombre de la categoría</label>
              <input id="first-category-name" name="name" required maxLength={80} autoComplete="off" className={`${inputClass} !mt-1 w-full`} placeholder="Ej. Mercado" />
            </div>
            <button type="submit" className="btn btn-primary shrink-0">Crear categoría</button>
          </form>
      </details>
      {error && <p role="alert" className="feedback feedback-error mb-5">{decodeURIComponent(error)}</p>}
      {success && <p role="status" className="feedback feedback-success mb-5">{decodeURIComponent(success)}</p>}
      <header className="overflow-hidden rounded-3xl border border-black/10 bg-white shadow-[0_12px_35px_rgba(23,35,31,0.07)]">
        <div className="bg-gradient-to-br from-ledger-green via-[#347957] to-[#1f5239] px-5 py-6 text-white sm:px-7 sm:py-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/70">Planificación mensual</p>
          <h1 className="mt-2 font-serif text-3xl text-white sm:text-4xl">Presupuesto por categoría</h1>
          <p className="mt-1 text-sm text-white/75">El disponible se suma desde las cuentas y bolsillos asignados a esta categoría; no crea un segundo saldo.</p>
        </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-black/5 bg-white px-5 py-4 sm:px-7">
          <p className="text-sm text-ledger-muted">Consulta el desempeño de cada categoría.</p>
          <MonthSelector yearMonth={yearMonth} basePath="/presupuestos/categorias" label="Mes del presupuesto" />
        </div>
      </header>

      <div className="mt-7 overflow-hidden rounded-2xl border border-black/10 bg-white shadow-sm">
        <div className="grid divide-y divide-black/5 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <SummaryCard label="Categorías" value={(categories ?? []).filter((category) => category.is_active).length.toString()} detail="activas" />
          <SummaryCard label="Con presupuesto" value={visibleEntries.filter((item) => (item.allocation?.budget ?? 0) > 0).length.toString()} detail="categoría y moneda este mes" />
          <SummaryCard label="Con alertas" value={visibleEntries.filter((item) => budgetByCategory.get(item.category.id)?.alert_threshold_percent !== null && budgetByCategory.has(item.category.id)).length.toString()} detail="configuradas" />
        </div>
      </div>

      <div className="mt-7 grid gap-5 lg:grid-cols-2">
        {visibleEntries.map(({ category, currency, allocation }) => {
          const budget = budgetByCategory.get(category.id)
          const assigned = allocation?.assigned ?? 0
          const rollover = allocation?.rollover ?? 0
          const totalBudget = allocation?.budget ?? 0
          const movement = (allocation?.savingsNet ?? 0) + (allocation?.transferMovement ?? 0) + (allocation?.yieldAmount ?? 0)
          const spent = allocation?.spent ?? 0
          const remaining = allocation?.available ?? 0
          const threshold = budget?.alert_threshold_percent ? Number(budget.alert_threshold_percent) : undefined
          const percent = totalBudget > 0 ? Math.min((spent / totalBudget) * 100, 100) : 0
          const isOverBudget = remaining < 0
          const isOverThreshold = !isOverBudget && threshold !== undefined && totalBudget > 0 && (spent / totalBudget) * 100 >= threshold

          return (
            <div key={`${category.id}:${currency}`} className="surface-card overflow-hidden">
              <div className="flex items-start justify-between gap-4 border-b border-ledger-line/70 bg-gradient-to-br from-white via-white to-ledger-green/5 p-5">
                <div>
                  <p className="text-base font-semibold text-ledger-text">{category.name} <span className="text-xs font-medium text-ledger-muted">· {currency}</span>{!category.is_active && <span className="ml-2 text-xs font-normal text-ledger-muted">Archivada</span>}</p>
                  <p className="mt-1 text-xs text-ledger-muted">{allocation?.locations ? `${allocation.locations} cuenta(s) o bolsillo(s) · ${percent.toFixed(0)}% utilizado` : 'Sin cuenta o bolsillo asociado'}</p>
                </div>
                <div className="text-right">
                  <p className={`text-lg font-semibold ${remaining >= 0 ? 'text-ledger-green' : 'text-red-700'}`}>{formatMoney(remaining, currency)}</p>
                  <p className="text-[11px] text-ledger-muted">restante</p>
                </div>
              </div>
              <div className="p-5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ledger-muted">Balance de movimientos</span>
                  <span className={isOverBudget ? 'font-medium text-red-700' : isOverThreshold ? 'font-medium text-amber-700' : 'font-medium text-ledger-text'}>
                  Movimientos de ahorro, transferencias y rendimiento: {formatMoney(movement, currency)}
                  </span>
                </div>
                <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-ledger-line/60">
                  <div
                    className={`h-full rounded-full ${isOverBudget ? 'bg-red-700' : isOverThreshold ? 'bg-amber-500' : 'bg-ledger-green'}`}
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <div className="mt-5 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3 xl:grid-cols-7">
                <Metric label="Presupuesto" value={assigned} currency={currency} />
                <Metric label={rollover < 0 ? 'Déficit anterior' : 'Sobrante'} value={rollover} currency={currency} />
                <Metric label="Gastos" value={spent} currency={currency} />
                <Metric label="Ahorro neto" value={allocation?.savingsNet ?? 0} currency={currency} />
                <Metric label="Transferencias netas" value={allocation?.transferMovement ?? 0} currency={currency} />
                <Metric label="Rendimiento estimado" value={allocation?.yieldAmount ?? 0} positive currency={currency} />
                <Metric label="Disponible" value={remaining} positive={remaining >= 0} negative={remaining < 0} currency={currency} />
                </div>
              {isOverBudget && <p className="mt-2 text-xs text-red-700">Superaste el presupuesto de esta categoría.</p>}
              {isOverThreshold && <p className="mt-2 text-xs text-amber-700">Cruzaste el umbral de alerta ({threshold}%).</p>}
              {totalBudget === 0 && <p className="mt-2 text-xs text-ledger-muted">Sin presupuesto ni sobrante para esta categoría este mes.</p>}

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
  return (
    <div className="rounded-sm bg-black/[0.03] px-2 py-1.5">
      <p className="text-ledger-muted">{label}</p>
      <p className={`mt-0.5 ${positive ? 'text-ledger-green' : negative ? 'text-red-700' : 'text-ledger-text'}`}>{formatMoney(value, currency)}</p>
    </div>
  )
}
