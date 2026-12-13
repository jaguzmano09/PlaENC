import { createHash, randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { getTrustedSiteOrigin } from '@/lib/site-origin'

const AUTHORIZATION_ENDPOINT = 'https://connect.trii.ws/oauth2/authorize'
const CLIENT_ID = 'https://plaenc.vercel.app/.well-known/oauth-client.json'
const RESOURCE = 'https://mcp.trii.ws/mcp'
const SCOPES = ['balance:read', 'portfolio:read', 'movements:read', 'market:read']
const COOKIE_PATH = '/api/portfolio/trii'

export async function GET(request: Request) {
  const origin = getTrustedSiteOrigin(request.url)
  if (!origin) return new Response('Unsupported site origin', { status: 400 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(new URL('/login', origin))
  const service = createServiceRoleClient()
  const { data: profile } = await service.from('user_profiles').select('role').eq('user_id', user.id).maybeSingle()
  if (profile?.role !== 'admin') return NextResponse.redirect(new URL('/inversiones?trii=provider_review', origin))

  const state = randomBytes(32).toString('base64url')
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const redirectUri = `${origin}/api/portfolio/trii/callback`
  const authorization = new URL(AUTHORIZATION_ENDPOINT)
  authorization.searchParams.set('client_id', CLIENT_ID)
  authorization.searchParams.set('redirect_uri', redirectUri)
  authorization.searchParams.set('response_type', 'code')
  authorization.searchParams.set('scope', SCOPES.join(' '))
  authorization.searchParams.set('state', state)
  authorization.searchParams.set('code_challenge', challenge)
  authorization.searchParams.set('code_challenge_method', 'S256')
  authorization.searchParams.set('resource', RESOURCE)

  const response = NextResponse.redirect(authorization)
  const cookieOptions = { httpOnly: true, maxAge: 600, path: COOKIE_PATH, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production' }
  response.cookies.set('trii_oauth_state', state, cookieOptions)
  response.cookies.set('trii_oauth_verifier', verifier, cookieOptions)
  response.cookies.set('trii_oauth_origin', origin, cookieOptions)
  response.cookies.set('trii_oauth_user', user.id, cookieOptions)
  return response
}
