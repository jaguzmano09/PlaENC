export type CategoryCurrencyAllocation = {
  categoryId: string
  currency: string
}

export function shouldShowCategoryInCurrency(
  categoryId: string,
  currency: string,
  isActive: boolean,
  allocations: CategoryCurrencyAllocation[],
) {
  if (allocations.some((allocation) => allocation.categoryId === categoryId && allocation.currency === currency)) return true

  const hasAnyAllocation = allocations.some((allocation) => allocation.categoryId === categoryId)
  return currency === 'COP' && isActive && !hasAnyAllocation
}
