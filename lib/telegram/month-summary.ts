import { summarizeDailyFlowsByCurrency } from '../data/dashboard-charts.ts'

type Movement = { type: string; amount: number | string; destination_amount: number | string | null; occurred_at: string; account_id: string; destination_account_id: string | null; category_id: string | null }
export type SummaryView = 'month' | 'today'

export function formatMovementSummary(transactions: Movement[], currencies: Map<string, string>, today: string, view: SummaryView) {
  const flows = summarizeDailyFlowsByCurrency(transactions, currencies)
  const period = view === 'today' ? `Hoy · ${today}` : `Mes actual · ${today.slice(0, 7)}`
  const lines = [`ASÍ SE MOVIÓ TU ${view === 'today' ? 'DÍA' : 'MES'}`, period, '']
  for (const [currency, days] of Array.from(flows.entries()).sort(([a], [b]) => a === 'COP' ? -1 : b === 'COP' ? 1 : a.localeCompare(b))) {
    const selected = Array.from(days.entries()).filter(([date]) => view === 'today'
      ? date === today
      : date >= `${today.slice(0, 7)}-01` && date <= today)
    if (!selected.length) continue
    const sum = selected.reduce((acc, [, value]) => ({ income: acc.income + value.income, expense: acc.expense + value.expense, transferIn: acc.transferIn + value.transferIn, transferOut: acc.transferOut + value.transferOut }), { income: 0, expense: 0, transferIn: 0, transferOut: 0 })
    const money = (value: number) => `${value.toLocaleString('es-CO', { maximumFractionDigits: 2 })} ${currency}`
    lines.push(`${currency}`, `Ingresos · ${money(sum.income)}`, `Gastos · ${money(sum.expense)}`, `Transferencias recibidas · ${money(sum.transferIn)}`, `Transferencias enviadas · ${money(sum.transferOut)}`, '')
  }
  if (lines.length === 3) lines.push('Aún no hay movimientos confirmados para este período.', '')
  lines.push('Las transferencias mueven dinero entre cuentas; no son ingresos ni gastos de consumo.')
  return lines.join('\n')
}
