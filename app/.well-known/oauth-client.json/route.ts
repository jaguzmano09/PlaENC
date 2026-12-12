import { NextResponse } from 'next/server'

const canonicalOrigin = 'https://plaenc.vercel.app'

export async function GET() {
  return NextResponse.json({
    client_id: `${canonicalOrigin}/.well-known/oauth-client.json`,
    client_name: 'PlaENC',
    client_uri: canonicalOrigin,
    application_type: 'web',
    redirect_uris: [
      `${canonicalOrigin}/api/portfolio/trii/callback`,
      'https://control-de-gastos-personales-nine.vercel.app/api/portfolio/trii/callback',
    ],
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
  }, { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=300' } })
}
