import { timingSafeEqual } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { encryptTriiTokens } from '@/lib/trii/vault'
import { isReadOnlyGrant } from '@/lib/trii/client'
import { portfolioProviderAdapters } from '@/lib/portfolio/provider-adapters'
import { getTrustedSiteOrigin } from '@/lib/site-origin'

const TOKEN_ENDPOINT = 'https://connect.trii.ws/oauth2/token'
const CLIENT_ID = 'https://plaenc.vercel.app/.well-known/oauth-client.json'
const REQUESTED_SCOPES = ['balance:read', 'portfolio:read', 'movements:read', 'market:read']
const COOKIE_PATH = '/api/portfolio/trii'
type TriiTokenResponse = { access_token?: string; refresh_token?: string; token_type?: string; expires_in?: number; scope?: string }

export async function GET(request: NextRequest) {
  const siteOrigin = getTrustedSiteOrigin(request.url)
  const redirectOrigin = siteOrigin ?? 'https://plaenc.vercel.app'
  const originCookie = request.cookies.get('trii_oauth_origin')?.value
  const ownerCookie = request.cookies.get('trii_oauth_user')?.value
  const code = request.nextUrl.searchParams.get('code')
  const state = request.nextUrl.searchParams.get('state')
  const storedState = request.cookies.get('trii_oauth_state')?.value
  const verifier = request.cookies.get('trii_oauth_verifier')?.value
  const clear = (response: NextResponse) => {
    const options = { expires: new Date(0), httpOnly: true, path: COOKIE_PATH, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production' }
    for (const name of ['trii_oauth_state', 'trii_oauth_verifier', 'trii_oauth_origin', 'trii_oauth_user']) response.cookies.set(name, '', options)
    return response
  }
  const fail = (reason: string) => clear(NextResponse.redirect(new URL(`/inversiones?trii=${reason}`, redirectOrigin)))
  let pendingToken: string | null = null

  if (!siteOrigin || !originCookie || originCookie !== siteOrigin) return fail('error')
  if (request.nextUrl.searchParams.has('error')) return fail('denied')
  if (!code || code.length > 4096 || !state || state.length > 200 || !storedState || !verifier || !safeEqual(state, storedState)) return fail('state')

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !ownerCookie || ownerCookie !== user.id) return fail('login')

  try {
    const tokenResponse = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      cache: 'no-store',
      body: new URLSearchParams({ grant_type: 'authorization_code', client_id: CLIENT_ID, code, redirect_uri: `${siteOrigin}/api/portfolio/trii/callback`, code_verifier: verifier, resource: 'https://mcp.trii.ws/mcp' }),
      signal: AbortSignal.timeout(12_000),
    })
    if (!tokenResponse.ok) return fail('token')
    const tokens = await tokenResponse.json() as TriiTokenResponse
    if (tokens.access_token) pendingToken = tokens.refresh_token ?? tokens.access_token
    if (!tokens.access_token || tokens.token_type?.toLowerCase() !== 'bearer') {
      const revoked = pendingToken ? await portfolioProviderAdapters.trii.revoke(pendingToken).catch(() => false) : true
      pendingToken = null
      return fail(revoked ? 'token' : 'scope_revoke_failed')
    }
    const scopes = tokens.scope ? tokens.scope.split(/\s+/).filter(Boolean) : REQUESTED_SCOPES
    if (!scopes.includes('portfolio:read') || !isReadOnlyGrant(scopes)) {
      const revoked = await portfolioProviderAdapters.trii.revoke(tokens.access_token).catch(() => false)
      pendingToken = null
      return fail(revoked ? 'scope' : 'scope_revoke_failed')
    }
    const service = createServiceRoleClient()
    const { error } = await service.from('portfolio_provider_connections').upsert({
      user_id: user.id,
      provider: 'trii',
      broker_name: 'Trii',
      token_ciphertext: encryptTriiTokens({ access_token: tokens.access_token, refresh_token: tokens.refresh_token ?? null, expires_at: tokens.expires_in ? Date.now() + tokens.expires_in * 1000 : null }),
      granted_scopes: scopes,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,provider,broker_name' })
    if (error) {
      const revoked = await portfolioProviderAdapters.trii.revoke(tokens.access_token).catch(() => false)
      pendingToken = null
      return fail(revoked ? 'save' : 'scope_revoke_failed')
    }
    pendingToken = null
    return clear(NextResponse.redirect(new URL('/inversiones?trii=connected', redirectOrigin)))
  } catch {
    const revoked = pendingToken ? await portfolioProviderAdapters.trii.revoke(pendingToken).catch(() => false) : true
    pendingToken = null
    return fail(revoked ? 'error' : 'scope_revoke_failed')
  }
}

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left)
  const rightBuffer = Buffer.from(right)
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer)
}
