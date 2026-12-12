import { NextResponse, type NextRequest } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { decryptTriiTokens } from '@/lib/trii/vault'
import { portfolioProviderAdapters } from '@/lib/portfolio/provider-adapters'
import { getTrustedSiteOrigin } from '@/lib/site-origin'

export async function POST(request: NextRequest) {
  const trustedOrigin = getTrustedSiteOrigin(request.url)
  const origin = trustedOrigin ?? 'https://plaenc.vercel.app'
  if (!trustedOrigin || request.headers.get('origin') !== trustedOrigin) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(new URL('/login', origin), 303)
  const service = createServiceRoleClient()
  const { data: connection } = await service.from('portfolio_provider_connections').select('id, provider, broker_name, token_ciphertext').eq('user_id', user.id).eq('provider', 'trii').eq('broker_name', 'Trii').maybeSingle()
  let providerRevoked = true

  if (connection) {
    try {
      const tokens = decryptTriiTokens<{ access_token?: string; refresh_token?: string | null }>(connection.token_ciphertext)
      const token = tokens.refresh_token || tokens.access_token
      const adapter = portfolioProviderAdapters[connection.provider]
      if (token && adapter) providerRevoked = await adapter.revoke(token)
      else if (token) providerRevoked = false
    } catch { providerRevoked = false }
  }

  const { error: movementError } = await service.from('portfolio_provider_movements').delete().eq('user_id', user.id).eq('connection_id', connection?.id ?? '00000000-0000-0000-0000-000000000000')
  const { error: snapshotError } = await service.from('portfolio_snapshots').delete().eq('user_id', user.id).eq('connection_id', connection?.id ?? '00000000-0000-0000-0000-000000000000')
  const { error: vaultError } = await service.from('portfolio_provider_connections').delete().eq('user_id', user.id).eq('provider', 'trii').eq('broker_name', 'Trii')
  if (movementError || snapshotError || vaultError) return NextResponse.redirect(new URL('/inversiones?trii=disconnect_error', origin), 303)
  return NextResponse.redirect(new URL(`/inversiones?trii=${providerRevoked ? 'disconnected' : 'disconnected_provider'}`, origin), 303)
}
