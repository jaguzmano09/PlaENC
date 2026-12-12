export type RecurrenceRule = {
  recurrence: 'weekly' | 'monthly' | 'quarterly' | 'annual' | 'every_n_days'
  interval_days: number | null
  start_date: string
  end_date: string | null
}

const DAY_MS = 86_400_000

function isoDate(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

function monthDay(year: number, monthIndex: number, day: number) {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
  return isoDate(new Date(Date.UTC(year, monthIndex, Math.min(day, lastDay))))
}

export function getOccurrenceDates(rule: RecurrenceRule, yearMonth: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(yearMonth)) return []
  const [year, month] = yearMonth.split('-').map(Number)
  const periodStart = Date.UTC(year, month - 1, 1)
  const periodEnd = Date.UTC(year, month, 1)
  const start = Date.parse(`${rule.start_date}T00:00:00Z`)
  if (!Number.isFinite(start) || start >= periodEnd) return []
  const lastAllowed = rule.end_date ? Date.parse(`${rule.end_date}T00:00:00Z`) : Number.POSITIVE_INFINITY
  const dates: string[] = []

  if (rule.recurrence === 'monthly' || rule.recurrence === 'quarterly' || rule.recurrence === 'annual') {
    const intervalMonths = rule.recurrence === 'monthly' ? 1 : rule.recurrence === 'quarterly' ? 3 : 12
    const anchor = new Date(start)
    const monthDelta = (year - anchor.getUTCFullYear()) * 12 + (month - 1 - anchor.getUTCMonth())
    if (monthDelta < 0 || monthDelta % intervalMonths !== 0) return []
    const candidate = monthDay(year, month - 1, anchor.getUTCDate())
    const value = Date.parse(`${candidate}T00:00:00Z`)
    return value >= start && value <= lastAllowed ? [candidate] : []
  }

  const interval = rule.recurrence === 'weekly' ? 7 : rule.interval_days
  if (!interval || interval < 1 || interval > 365) return []
  const step = interval * DAY_MS
  const firstIndex = Math.max(0, Math.ceil((periodStart - start) / step))
  for (let occurrence = start + firstIndex * step; occurrence < periodEnd && occurrence <= lastAllowed; occurrence += step) {
    dates.push(isoDate(new Date(occurrence)))
  }
  return dates
}
