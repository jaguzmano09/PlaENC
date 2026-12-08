export type DashboardDestination = {
  id: string
  accountId: string
  name: string
  accountName: string
  categoryId: string | null
  categoryName: string | null
  available: number | null
  assigned: number
  rollover: number
  spent: number
  yieldAmount: number
  hasBudget: boolean
  hasActivity: boolean
  hasPeriodAssignment: boolean
  isPocket: boolean
  isActive: boolean
}

type Account = { id: string; name: string; is_active: boolean; has_wallets: boolean }

/** Presentation grouping only: sum child destinations, never the parent again. */
export function groupDashboardAccounts(accounts: Account[], destinations: DashboardDestination[]) {
  return accounts.map((account) => {
    const children = destinations
      .filter((destination) => destination.accountId === account.id)
      .sort((a, b) => Number(b.isActive && b.hasActivity) - Number(a.isActive && a.hasActivity)
        || Number(b.isActive && b.hasBudget) - Number(a.isActive && a.hasBudget)
        || Number(b.hasActivity) - Number(a.hasActivity)
        || a.name.localeCompare(b.name, 'es-CO'))
    const funded = children.filter((destination) => destination.available !== null)
    const available = funded.length ? funded.reduce((sum, destination) => sum + destination.available!, 0) : null
    return {
      ...account,
      destinations: children,
      available,
      partial: funded.length > 0 && funded.length < children.length,
      activePeriodActivity: account.is_active && children.some((destination) => destination.isActive && (destination.hasActivity || destination.hasPeriodAssignment)),
      relevant: children.some((destination) => destination.hasActivity || destination.hasBudget || (destination.available !== null && destination.available !== 0)),
    }
  }).sort((a, b) => Number(b.relevant) - Number(a.relevant)
    || Number(b.activePeriodActivity) - Number(a.activePeriodActivity)
    || Number(b.is_active) - Number(a.is_active)
    || a.name.localeCompare(b.name, 'es-CO'))
}
