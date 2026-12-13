import type { CopReferenceRates } from '@/lib/finance/exchange-rates'

export type PortfolioCurrencyTotal = {
  current: number
  unvaluedCount: number
}

export function calculatePortfolioCopEstimate(
  totals: Map<string, PortfolioCurrencyTotal>,
  rates: CopReferenceRates,
  asOfDate: string,
) {
  let knownCop = 0
  let missingRates = 0
  let unvaluedPositions = 0
  const usedRates: Array<{ currency: string; rateToCop: number; rateDate: string }> = []

  for (const [currency, total] of Array.from(totals.entries())) {
    unvaluedPositions += total.unvaluedCount
    if (total.current === 0) continue
    const rate = rates[currency]
    const rateAgeDays = rate ? (Date.parse(`${asOfDate}T12:00:00Z`) - Date.parse(`${rate.rateDate}T12:00:00Z`)) / 86_400_000 : Infinity
    if (!rate || !Number.isFinite(rate.rateToCop) || rate.rateToCop <= 0 || !Number.isFinite(rateAgeDays) || rateAgeDays < 0 || rateAgeDays > 7) {
      missingRates++
      continue
    }
    knownCop += total.current * rate.rateToCop
    if (currency !== 'COP') usedRates.push({ currency, rateToCop: rate.rateToCop, rateDate: rate.rateDate })
  }

  return {
    knownCop,
    complete: missingRates === 0 && unvaluedPositions === 0,
    missingRates,
    unvaluedPositions,
    usedRates,
  }
}
