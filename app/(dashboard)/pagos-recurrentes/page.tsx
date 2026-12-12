import Link from 'next/link'
import { WorkspacePageHeader } from '@/components/ui/WorkspacePageHeader'
import { createClient } from '@/lib/supabase/server'
import { formatMoney } from '@/lib/finance/currency'
import { getOccurrenceDates } from '@/lib/recurring/schedule'
import { saveRecurringObligation, setRecurringObligationState } from '@/lib/actions/recurring-obligations'
import { currentYearMonth, formatYearMonth, shiftYearMonth, todayInBogota } from '@/lib/date-utils'

const recurrenceLabels: Record<string, string> = { weekly: 'Semanal', monthly: 'Mensual', quarterly: 'Trimestral', annual: 'Anual', every_n_days: 'Cada cierto número de días' }
type Obligation = { id: string; name: string; description: string | null; recurrence: 'weekly' | 'monthly' | 'quarterly' | 'annual' | 'every_n_days'; interval_days: number | null; start_date: string; end_date: string | null; expected_amount: number | null; expected_amount_kind: 'fixed' | 'estimated' | 'unknown'; currency_code: string; paused_at: string | null; archived_at: string | null }
type LinkedTransaction = { recurring_obligation_id: string | null; recurring_due_date: string | null; status: string }

function paymentHref(item: Obligation, dueDate: string) {
  const params = new URLSearchParams({ type: 'Gasto', description: item.name, occurred_at: dueDate, recurring_obligation_id: item.id, recurring_due_date: dueDate })
  if (item.expected_amount) params.set('amount', String(item.expected_amount))
  return `/transacciones/nueva?${params.toString()}`
}

export default async function RecurringPaymentsPage({ searchParams }: { searchParams: Promise<{ period?: string; error?: string; saved?: string; paid?: string }> }) {
  const filters = await searchParams
  const period = /^\d{4}-(0[1-9]|1[0-2])$/.test(filters.period ?? '') ? filters.period! : currentYearMonth()
  const supabase = await createClient()
  const [{ data: obligations, error: obligationsError }, { data: linked, error: linkedError }] = await Promise.all([
    supabase.from('recurring_obligations').select('*').order('start_date', { ascending: false }),
    supabase.from('transactions').select('recurring_obligation_id, recurring_due_date, status').not('recurring_obligation_id', 'is', null),
  ])
  if (obligationsError || linkedError) throw new Error('Recurring payment data could not be loaded')
  const entries = (obligations ?? []) as Obligation[]
  const paid = new Set(((linked ?? []) as LinkedTransaction[]).filter((row) => row.status === 'confirmada' && row.recurring_obligation_id && row.recurring_due_date).map((row) => `${row.recurring_obligation_id}:${row.recurring_due_date}`))

  return <div className="mx-auto max-w-5xl space-y-6">
    <WorkspacePageHeader guide={["Añade el compromiso y su frecuencia. Para una factura de luz usa un valor estimado o déjalo como desconocido.","Cuando pagues, elige «Registrar pago» y ajusta el importe real. Confirma el gasto para que quede registrado."]} title="Pagos recurrentes" description="Ten presentes las fechas. Un pago solo queda registrado cuando confirmas su gasto." context="Compromisos del mes" />
    <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-ledger-line bg-ledger-canvas/80 p-4">
      <div><p className="text-sm text-ledger-muted">Período consultado</p><h2 className="font-serif text-xl text-ledger-text">{formatYearMonth(period)}</h2></div>
      <nav aria-label="Cambiar período" className="flex gap-2"><Link className="btn btn-secondary" href={`/pagos-recurrentes?period=${shiftYearMonth(period, -1)}`}>Anterior</Link><Link className="btn btn-secondary" href={`/pagos-recurrentes?period=${shiftYearMonth(period, 1)}`}>Siguiente</Link></nav>
    </div>
    {filters.error && <p role="alert" className="feedback feedback-error">{filters.error === 'invalid' ? 'Revisa los datos del compromiso.' : filters.error === 'already_paid' ? 'Ese vencimiento ya está asociado a un gasto confirmado.' : filters.error === 'schedule_locked' ? 'Este compromiso ya tiene gastos asociados. Para conservar el historial, archívalo y crea otro con el nuevo calendario.' : 'No pudimos guardar el cambio. Inténtalo de nuevo.'}</p>}
    {filters.saved && <p role="status" className="feedback feedback-success">Compromiso guardado.</p>}
    {filters.paid && <p role="status" className="feedback feedback-success">El gasto quedó confirmado y asociado a este pago.</p>}

    <section id="create-recurring" className="surface-card scroll-mt-24 p-5 sm:p-6">
      <h2 className="font-serif text-2xl text-ledger-text">Añadir un pago o compromiso</h2>
      <p className="mt-1 max-w-3xl text-sm leading-6 text-ledger-muted">Servicios, arriendo, suscripciones, seguros y cualquier obligación que se repita. El valor puede variar o quedar vacío.</p>
      <form action={saveRecurringObligation} className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="text-sm">Nombre<input className="input mt-1 w-full" name="name" required maxLength={120} placeholder="Factura de energía" /></label>
        <label className="text-sm">Frecuencia<select className="input mt-1 w-full" name="recurrence" defaultValue="monthly"><option value="weekly">Semanal</option><option value="monthly">Mensual</option><option value="quarterly">Trimestral</option><option value="annual">Anual</option><option value="every_n_days">Cada cierto número de días</option></select></label>
        <label className="text-sm">Intervalo en días (solo frecuencia personalizada)<input className="input mt-1 w-full" name="interval_days" type="number" min="1" max="365" placeholder="Ej. 14" /></label>
        <label className="text-sm">Primera fecha de vencimiento<input className="input mt-1 w-full" name="start_date" type="date" required /></label>
        <label className="text-sm">Fecha final (opcional)<input className="input mt-1 w-full" name="end_date" type="date" /></label>
        <label className="text-sm">Tipo de valor<select className="input mt-1 w-full" name="expected_amount_kind" defaultValue="unknown"><option value="unknown">No conozco un valor</option><option value="estimated">Estimado o variable</option><option value="fixed">Valor fijo</option></select></label>
        <label className="text-sm">Valor esperado<input className="input mt-1 w-full" name="expected_amount" type="number" min="0.000001" step="any" placeholder="Opcional si se conoce" /></label>
        <label className="text-sm">Moneda<input className="input mt-1 w-full" name="currency_code" defaultValue="COP" required maxLength={5} placeholder="COP, USD, USDC…" /><span className="mt-1 block text-xs text-ledger-muted">Usa el código de moneda de la cuenta donde registrarás el gasto.</span></label>
        <label className="text-sm sm:col-span-2">Nota opcional<textarea className="input mt-1 w-full" name="description" maxLength={500} rows={2} placeholder="Dato útil para identificar el cobro" /></label>
        <button className="btn btn-primary sm:col-span-2 sm:justify-self-start">Guardar compromiso</button>
      </form>
    </section>

    <section aria-labelledby="recurring-list-title" className="space-y-4">
      <div><h2 id="recurring-list-title" className="font-serif text-2xl text-ledger-text">Compromisos</h2><p className="mt-1 text-sm text-ledger-muted">Estado de cada vencimiento en {formatYearMonth(period)}. «Registrar pago» abre el gasto para que revises cuenta, categoría y valor.</p></div>
      {entries.length === 0 && <div className="surface-card p-6 text-sm text-ledger-muted"><p>Aún no tienes pagos guardados. Añade una factura, suscripción u otro compromiso para seguir sus vencimientos.</p><a href="#create-recurring" className="btn btn-secondary mt-3">Añadir un compromiso</a></div>}
      {entries.map((item) => {
        const archivedOn = item.archived_at ? todayInBogota(new Date(item.archived_at)) : null
        const dates = getOccurrenceDates(item, period).filter((date) => !archivedOn || date <= archivedOn)
        return <article key={item.id} className={`surface-card p-5 ${item.archived_at ? 'opacity-60' : ''}`}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><div className="flex flex-wrap items-center gap-2"><h3 className="text-lg font-semibold text-ledger-text">{item.name}</h3><span className="rounded-full bg-ledger-green/10 px-2.5 py-1 text-xs text-ledger-green">{recurrenceLabels[item.recurrence]}{item.recurrence === 'every_n_days' ? ` · ${item.interval_days} días` : ''}</span>{item.paused_at && !item.archived_at && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs text-amber-900">En pausa</span>}{item.archived_at && <span className="rounded-full bg-stone-200 px-2.5 py-1 text-xs">Archivado</span>}</div>
              {item.description && <p className="mt-1 text-sm text-ledger-muted">{item.description}</p>}
              <p className="mt-2 text-sm text-ledger-muted">{item.expected_amount === null ? 'Sin valor estimado' : `${item.expected_amount_kind === 'fixed' ? 'Valor fijo de referencia' : 'Estimado · puede variar'}: ${formatMoney(item.expected_amount, item.currency_code)}`}</p>
            </div>
            {!item.archived_at && <div className="flex flex-wrap gap-2"><form action={setRecurringObligationState}><input type="hidden" name="id" value={item.id} /><input type="hidden" name="action" value={item.paused_at ? 'resume' : 'pause'} /><button className="btn btn-secondary">{item.paused_at ? 'Reanudar' : 'Pausar'}</button></form><form action={setRecurringObligationState}><input type="hidden" name="id" value={item.id} /><input type="hidden" name="action" value="archive" /><button className="btn btn-secondary">Archivar</button></form></div>}
          </div>
          {!item.archived_at && <div className="mt-4 grid gap-2 sm:grid-cols-2">{dates.map((dueDate) => {
            const isPaid = paid.has(`${item.id}:${dueDate}`)
            const today = todayInBogota()
            return <div key={dueDate} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ledger-line bg-ledger-canvas/60 p-3"><div><p className="font-medium text-ledger-text">{new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${dueDate}T12:00:00Z`))}</p><p className={`text-xs ${isPaid ? 'text-ledger-green' : item.paused_at ? 'text-ledger-muted' : dueDate < today ? 'text-amber-800' : 'text-ledger-muted'}`}>{isPaid ? 'Pagado · gasto confirmado' : item.paused_at ? 'En pausa' : dueDate < today ? 'Pendiente · vencido' : 'Pendiente'}</p></div>{!isPaid && !item.paused_at && <Link className="btn btn-primary" href={paymentHref(item, dueDate)}>Registrar pago</Link>}</div>
          })}{dates.length === 0 && <p className="text-sm text-ledger-muted">Sin vencimientos en este período.</p>}</div>}
          {!item.archived_at && <details className="mt-4 border-t border-ledger-line pt-3"><summary className="cursor-pointer text-sm font-medium text-ledger-green">Editar compromiso</summary><form action={saveRecurringObligation} className="mt-3 grid gap-3 sm:grid-cols-2"><input type="hidden" name="id" value={item.id} /><label className="text-sm">Nombre<input className="input mt-1 w-full" name="name" required maxLength={120} defaultValue={item.name} /></label><label className="text-sm">Frecuencia<select className="input mt-1 w-full" name="recurrence" defaultValue={item.recurrence}><option value="weekly">Semanal</option><option value="monthly">Mensual</option><option value="quarterly">Trimestral</option><option value="annual">Anual</option><option value="every_n_days">Cada cierto número de días</option></select></label><label className="text-sm">Intervalo en días<input className="input mt-1 w-full" name="interval_days" type="number" min="1" max="365" defaultValue={item.interval_days ?? ''} /></label><label className="text-sm">Inicio<input className="input mt-1 w-full" name="start_date" type="date" required defaultValue={item.start_date} /></label><label className="text-sm">Fin<input className="input mt-1 w-full" name="end_date" type="date" defaultValue={item.end_date ?? ''} /></label><label className="text-sm">Tipo de valor<select className="input mt-1 w-full" name="expected_amount_kind" defaultValue={item.expected_amount_kind}><option value="unknown">No conozco un valor</option><option value="estimated">Estimado o variable</option><option value="fixed">Valor fijo</option></select></label><label className="text-sm">Valor esperado<input className="input mt-1 w-full" name="expected_amount" type="number" min="0.000001" step="any" defaultValue={item.expected_amount ?? ''} /></label><label className="text-sm">Moneda<input className="input mt-1 w-full" name="currency_code" required defaultValue={item.currency_code} maxLength={5} /></label><label className="text-sm sm:col-span-2">Nota<textarea className="input mt-1 w-full" name="description" maxLength={500} defaultValue={item.description ?? ''} rows={2} /></label><button className="btn btn-secondary sm:col-span-2 sm:justify-self-start">Guardar cambios</button></form></details>}
        </article>
      })}
    </section>
    <p className="text-xs leading-5 text-ledger-muted">Los recordatorios no son cargos automáticos ni verifican pagos externos. El estado pagado aparece únicamente cuando confirmas un gasto asociado. No enviamos notificaciones externas en esta versión.</p>
  </div>
}
