export function calculateManualPositionValue(units: string, unitPrice: string): number | null {
  if (!units.trim() || !unitPrice.trim()) return null
  const quantity = Number(units)
  const price = Number(unitPrice)
  const total = quantity * price
  if (!Number.isFinite(quantity) || !Number.isFinite(price) || quantity <= 0 || price <= 0
    || !Number.isFinite(total) || total > 1e14) return null
  return Number(total.toFixed(6))
}
