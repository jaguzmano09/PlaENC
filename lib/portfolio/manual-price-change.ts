type ManualPortfolioValuation = {
  asset_name: string
  asset_type: string
  ticker: string | null
  quantity: number
  current_value: number | null
  currency_code: string
  valued_at: string | null
}

export function compareManualStockValuation(
  previous: ManualPortfolioValuation,
  next: ManualPortfolioValuation,
) {
  const isStockLike = (type: string) => type === 'stock' || type === 'etf'
  const previousTicker = previous.ticker?.trim().toUpperCase() ?? ''
  const nextTicker = next.ticker?.trim().toUpperCase() ?? ''
  const sameIdentity = previousTicker && nextTicker
    ? previousTicker === nextTicker
    : previous.asset_name.trim().toLocaleLowerCase() === next.asset_name.trim().toLocaleLowerCase()

  if (!isStockLike(previous.asset_type) || previous.asset_type !== next.asset_type
    || !sameIdentity || previous.currency_code !== next.currency_code
    || previous.current_value === null || next.current_value === null
    || !previous.valued_at || previous.quantity <= 0 || next.quantity <= 0
    || previous.current_value <= 0 || next.current_value <= 0) {
    return { change_pct: null, change_compared_at: null }
  }

  const previousUnitPrice = previous.current_value / previous.quantity
  const nextUnitPrice = next.current_value / next.quantity
  if (!Number.isFinite(previousUnitPrice) || previousUnitPrice <= 0 || !Number.isFinite(nextUnitPrice)) {
    return { change_pct: null, change_compared_at: null }
  }

  return {
    change_pct: ((nextUnitPrice - previousUnitPrice) / previousUnitPrice) * 100,
    change_compared_at: previous.valued_at,
  }
}
