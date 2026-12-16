export type LocationRef = {
  account_id: string
  wallet_id: string | null
  category_id: string | null
}

export type LocationBudgetRow = {
  account_id: string | null
  wallet_id: string | null
  assigned_amount: number | string | null
  rollover_amount: number | string | null
}

export type LocationTransferRow = {
  destination_account_id: string | null
  destination_wallet_id: string | null
  destination_category_id: string | null
  amount: number | string | null
  destination_amount: number | string | null
}

export function findLocationBudget(location: Pick<LocationRef, 'account_id' | 'wallet_id'>, budgets: LocationBudgetRow[]) {
  if (location.wallet_id) {
    return budgets.find((budget) => budget.wallet_id === location.wallet_id)
  }
  return budgets.find((budget) => budget.wallet_id === null && budget.account_id === location.account_id)
}

export function hasLocationTransferIn(location: LocationRef, transfers: LocationTransferRow[]) {
  if (!location.category_id) return false
  return transfers.some((transfer) => {
    if (transfer.destination_category_id !== location.category_id) return false
    const matches = location.wallet_id
      ? transfer.destination_wallet_id === location.wallet_id
      : transfer.destination_wallet_id === null && transfer.destination_account_id === location.account_id
    return matches && Number(transfer.destination_amount ?? transfer.amount ?? 0) > 0
  })
}
