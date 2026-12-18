export function manualComparison(rows: Array<{quantity: number; cost_basis: number; current_value: number | null}>) {
  const comparable = rows.filter(row => row.current_value !== null && Number(row.quantity) > 0 && Number(row.cost_basis) > 0)
  return {
    count: comparable.length,
    cost: comparable.reduce((sum, row) => sum + Number(row.quantity) * Number(row.cost_basis), 0),
    value: comparable.reduce((sum, row) => sum + Number(row.current_value), 0),
  }
}
