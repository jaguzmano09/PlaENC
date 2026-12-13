import 'server-only'
import { fetchTriiPortfolio, refreshTriiTokens, revokeTriiGrant } from '@/lib/trii/client'

export type PortfolioProviderTokens = { access_token: string; refresh_token: string | null; expires_at: number | null }

export type PortfolioProviderAdapter = {
  refresh: (tokens: PortfolioProviderTokens, scopes: string[]) => Promise<PortfolioProviderTokens>
  readPortfolio: (tokens: PortfolioProviderTokens, scopes: string[], watch?: string[]) => Promise<Awaited<ReturnType<typeof fetchTriiPortfolio>>>
  revoke: (token: string) => Promise<boolean>
}

export const portfolioProviderAdapters: Record<string, PortfolioProviderAdapter> = {
  trii: {
    refresh: refreshTriiTokens,
    readPortfolio: fetchTriiPortfolio,
    revoke: revokeTriiGrant,
  },
}
