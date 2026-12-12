import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getOccurrenceDates } from '@/lib/recurring/schedule'
import { todayInBogota } from '@/lib/date-utils'

type Obligation = { id: string; name: string; recurrence: 'weekly' | 'monthly' | 'quarterly' | 'annual' | 'every_n_days'; interval_days: number | null; start_date: string; end_date: string | null; paused_at: string | null; archived_at: string | null }

export async function RecurringPaymentsSummary({ period }: { period: string }) {
  const supabase = await createClient()
  const [{ data: obligations, error: obligationsError }, { data: transactions, error: transactionsError }] = await Promise.all([
    supabase.from('recurring_obligations').select('id, name, recurrence, interval_days, start_date, end_date, paused_at, archived_at'),
    supabase.from('transactions').select('recurring_obligation_id, recurring_due_date, status').not('recurring_obligation_id', 'is', null),
  ])
  if (obligationsError || transactionsError) throw new Error('Recurring payment summary could not be loaded')
  const paid = new Set((transactions ?? []).filter((item) => item.status === 'confirmada' && item.recurring_due_date && item.recurring_obligation_id).map((item) => `${item.recurring_obligation_id}:${item.recurring_due_date}`))
  const due = ((obligations ?? []) as Obligation[]).flatMap((item) => {
    const archivedOn = item.archived_at ? todayInBogota(new Date(item.archived_at)) : null
    return getOccurrenceDates(item, period).filter((date) => !archivedOn || date <= archivedOn).map((date) => ({
      id: item.id,
      name: item.name,
      date,
      isPaid: paid.has(`${item.id}:${date}`),
      isPaused: Boolean(item.paused_at && !item.archived_at),
    }))
  }).sort((a, b) => a.date.localeCompare(b.date))
  const visible = due.slice(0, 4)
  return <section aria-labelledby="recurring-summary-title" className="origin-dashboard__attention mt-6">
    <div className="origin-dashboard__section-heading"><div><h2 id="recurring-summary-title">Pagos que se repiten</h2><p className="mt-1 text-sm text-ledger-muted">{due.length ? `Vencimientos de ${period}. Solo cuentan como pagados al confirmar el gasto.` : `No hay vencimientos registrados para ${period}.`}</p></div><Link href={`/pagos-recurrentes?period=${period}`} className="context-text-link">Administrar compromisos</Link></div>
    {visible.length > 0 && <ul className="grid gap-2 sm:grid-cols-2">{visible.map((item) => <li key={`${item.id}:${item.date}`} className="flex items-center justify-between gap-3 rounded-xl border border-ledger-line bg-ledger-canvas/65 p-3"><span><strong className="block text-sm text-ledger-text">{item.name}</strong><span className="text-xs text-ledger-muted">{new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${item.date}T12:00:00Z`))}</span></span><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${item.isPaid ? 'bg-ledger-green/10 text-ledger-green' : item.isPaused ? 'bg-stone-200 text-stone-700' : 'bg-amber-100 text-amber-900'}`}>{item.isPaid ? 'Pagado' : item.isPaused ? 'En pausa' : 'Pendiente'}</span></li>)}</ul>}
  </section>
}
