export type CurrencyBudgetLocation = {
  id: string
  name: string
  categoryId: string | null
  category: string
  budget: number
  spent: number
  available: number
}

export type CurrencyBudgetCategory = {
  id: string
  name: string
  budget: number
  spent: number
  available: number
  locations: CurrencyBudgetLocation[]
}

export function groupCurrencyBudgetsByCategory(locations: CurrencyBudgetLocation[]): CurrencyBudgetCategory[] {
  const categories = new Map<string, CurrencyBudgetCategory>()
  for (const location of locations) {
    const id = location.categoryId ?? 'unassigned'
    const category = categories.get(id) ?? {
      id,
      name: location.category,
      budget: 0,
      spent: 0,
      available: 0,
      locations: [],
    }
    category.budget += location.budget
    category.spent += location.spent
    category.available += location.available
    category.locations.push(location)
    categories.set(id, category)
  }
  return Array.from(categories.values()).sort((left, right) => left.name.localeCompare(right.name, 'es'))
}
