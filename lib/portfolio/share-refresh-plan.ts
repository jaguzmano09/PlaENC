export function planShareRefresh(input: {
  selected: boolean
  quoteTime: string | null | undefined
  unitPrice: number | null | undefined
  previousTime: string | null
}): 'skip' | 'missing' | 'unchanged' | 'update' {
  if (!input.selected) return 'skip'
  const quoteTime = input.quoteTime ? Date.parse(input.quoteTime) : NaN
  if (!Number.isFinite(quoteTime) || !Number.isFinite(input.unitPrice) || !(Number(input.unitPrice) > 0)) return 'missing'
  const previousTime = input.previousTime ? Date.parse(input.previousTime) : NaN
  if (Number.isFinite(previousTime) && quoteTime <= previousTime) return 'unchanged'
  return 'update'
}
