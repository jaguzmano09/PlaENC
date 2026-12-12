export type DestinationHistory = { description: string | null; type: string; account_id: string | null; wallet_id: string | null }
export type DestinationPattern = { description: string; type: string; accountId: string; walletId: string | null; count: number; blocked?: boolean; ambiguous?: boolean }

const stopWords = new Set(['para', 'por', 'con', 'del', 'las', 'los', 'una', 'uno', 'unos', 'unas', 'el', 'la', 'de', 'en', 'y', 'un', 'al'])
export function normalizeDescription(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ')
}

export function buildDestinationPatterns(rows: DestinationHistory[], includeBlocked = false): DestinationPattern[] {
  const grouped = new Map<string, { type: string; description: string; destinations: Map<string, DestinationPattern> }>()
  for (const row of rows) {
    const description = normalizeDescription(row.description ?? '')
    if (description.length < 3 || !row.account_id || !['Gasto', 'Ingreso'].includes(row.type)) continue
    const key = `${row.type}:${description}`
    const group = grouped.get(key) ?? { type: row.type, description, destinations: new Map<string, DestinationPattern>() }
    const target = `${row.account_id}:${row.wallet_id ?? ''}`
    const item = group.destinations.get(target) ?? { description, type: row.type, accountId: row.account_id, walletId: row.wallet_id, count: 0 }
    item.count++
    group.destinations.set(target, item)
    grouped.set(key, group)
  }
  return Array.from(grouped.values()).flatMap((group) => {
    const choices = Array.from(group.destinations.values())
    if (!includeBlocked && (choices.length !== 1 || choices[0].count < 2)) return []
    return [{ ...choices[0], ambiguous: choices.length > 1, blocked: choices.length !== 1 || choices[0].count < 2 }]
  })
}

export function suggestDestination(description: string, type: string, patterns: DestinationPattern[]): DestinationPattern | null {
  const query = normalizeDescription(description)
  if (query.length < 3) return null
  const words = (value: string) => new Set(value.split(' ').filter((word) => word.length >= 3 && !stopWords.has(word)))
  const queryWords = words(query)
  const matches = patterns.filter((pattern) => {
    if (pattern.type !== type) return false
    if (pattern.description === query) return true
    const patternWords = words(pattern.description)
    if (queryWords.size < 2 || patternWords.size < 2) return false
    const overlap = Array.from(queryWords).filter((word) => patternWords.has(word)).length
    return overlap >= 2 && overlap / Math.max(queryWords.size, patternWords.size) >= 0.75
  })
  if (matches.some(item => item.blocked)) return null
  const targets = new Set(matches.map((item) => `${item.accountId}:${item.walletId ?? ''}`))
  return targets.size === 1 ? matches.sort((a, b) => b.count - a.count)[0] ?? null : null
}
