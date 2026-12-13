import { NextResponse, type NextRequest } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { hasValidCronAuthorization } from '@/lib/security/cron-auth'
import { getTrustedSiteOrigin } from '@/lib/site-origin'
import { decryptTriiTokens, encryptTriiTokens } from '@/lib/trii/vault'
import type { NormalizedMovement, NormalizedPosition, TriiTokens } from '@/lib/trii/client'
import { portfolioProviderAdapters } from '@/lib/portfolio/provider-adapters'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Connection = { id: string; user_id: string; provider: string; broker_name: string; token_ciphertext: string; granted_scopes: string[]; updated_at: string }

export async function POST(request: NextRequest) {
  const trustedOrigin = getTrustedSiteOrigin(request.url)
  const origin = trustedOrigin ?? 'https://plaenc.vercel.app'
  if (!trustedOrigin || request.headers.get('origin') !== trustedOrigin) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(new URL('/login', origin), 303)
  const service = createServiceRoleClient()
  const { data, error } = await service.from('portfolio_provider_connections').select('id, user_id, provider, broker_name, token_ciphertext, granted_scopes, updated_at').eq('user_id', user.id).eq('provider', 'trii').eq('broker_name', 'Trii').maybeSingle()
  if (error || !data) return NextResponse.redirect(new URL('/inversiones?trii=not_connected', origin), 303)
  const result = await syncConnection(service, data as Connection, true)
  const response = NextResponse.redirect(new URL(`/inversiones?trii=${result.ok ? 'synced' : result.code}`, origin), 303)
  if (result.ok && 'diagnostics' in result && result.diagnostics) {
    // Short-lived, owner-only diagnostics. They explain quote discovery without
    // storing amounts, position names or tokens. Browsers cap cookie size, so an
    // oversized payload is dropped instead of breaking the redirect.
    const value = Buffer.from(JSON.stringify(result.diagnostics)).toString('base64url')
    if (value.length <= 3800) {
      response.cookies.set('trii_diag', value, {
        httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/inversiones', maxAge: 3600,
      })
    }
  }
  return response
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) return NextResponse.json({ error: 'Cron authentication unavailable' }, { status: 503 })
  if (!hasValidCronAuthorization(request.headers.get('authorization'), secret)) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  const service = createServiceRoleClient()
  const { data, error } = await service.from('portfolio_provider_connections').select('id, user_id, provider, broker_name, token_ciphertext, granted_scopes, updated_at').order('user_id')
  if (error) return NextResponse.json({ error: 'Portfolio sync unavailable' }, { status: 500 })
  let succeeded = 0
  let failed = 0
  for (const connection of (data ?? []) as Connection[]) {
    const result = await syncConnection(service, connection, false)
    if (result.ok) succeeded++
    else failed++
  }
  return NextResponse.json({ ok: failed === 0, processed: succeeded + failed, succeeded, failed })
}

async function syncConnection(service: ReturnType<typeof createServiceRoleClient>, connection: Connection, force = false) {
  try {
    const { data: latest } = await service.from('portfolio_snapshots').select('captured_at').eq('user_id', connection.user_id).eq('connection_id', connection.id).order('captured_at', { ascending: false }).limit(1).maybeSingle()
    if (!force && latest?.captured_at && Date.now() - Date.parse(latest.captured_at) < 30 * 60_000) return { ok: true as const }
    const original = decryptTriiTokens<TriiTokens>(connection.token_ciphertext)
    const adapter = portfolioProviderAdapters[connection.provider]
    if (!adapter) return { ok: false as const, code: 'provider_not_available' }
    const tokens = await adapter.refresh(original, connection.granted_scopes)
    if (JSON.stringify(tokens) !== JSON.stringify(original)) {
      // Persist a rotated refresh token before reading holdings: a later read can fail independently.
      const { data: saved, error: saveError } = await service.from('portfolio_provider_connections')
        .update({ token_ciphertext: encryptTriiTokens(tokens), updated_at: new Date().toISOString() })
        .eq('id', connection.id).eq('user_id', connection.user_id)
        .eq('updated_at', connection.updated_at)
        .select('id').maybeSingle()
      if (saveError || !saved) return { ok: false as const, code: 'sync_error' }
    }
    const data = await adapter.readPortfolio(tokens, connection.granted_scopes)
    const { data: snapshot, error: snapshotError } = await service.from('portfolio_snapshots')
      .insert({ user_id: connection.user_id, provider: connection.provider, broker_name: connection.broker_name, connection_id: connection.id, captured_at: data.capturedAt }).select('id').single()
    if (snapshotError || !snapshot) return { ok: false, code: 'sync_error' }

    const snapshotId = snapshot.id
    const positions = uniquePositions(data.positions).map((position) => ({ ...position, snapshot_id: snapshotId, user_id: connection.user_id }))
    const { error: positionsError } = positions.length
      ? await service.from('portfolio_snapshot_positions').insert(positions)
      : { error: null }
    if (positionsError) {
      await service.from('portfolio_snapshots').delete().eq('id', snapshotId).eq('user_id', connection.user_id)
      return { ok: false, code: 'sync_error' }
    }

    const movements = uniqueMovements(data.movements).map((movement) => ({ ...movement, provider: connection.provider, broker_name: connection.broker_name, connection_id: connection.id, user_id: connection.user_id }))
    if (movements.length) {
      const { error } = await service.from('portfolio_provider_movements').upsert(movements, { onConflict: 'connection_id,external_movement_id', ignoreDuplicates: true })
      if (error) {
        await service.from('portfolio_snapshots').delete().eq('id', snapshotId).eq('user_id', connection.user_id)
        return { ok: false, code: 'sync_error' }
      }
    }

    return { ok: true as const, diagnostics: data.diagnostics }
  } catch (error) {
    const code = error instanceof Error && ['trii_initialize_failed', 'trii_reconnect_required', 'trii_read_tools_unavailable', 'trii_portfolio_format_unavailable', 'trii_provider_unavailable', 'trii_vault_unavailable'].includes(error.message) ? error.message : 'sync_error'
    return { ok: false as const, code }
  }
}

function uniquePositions(rows: NormalizedPosition[]) {
  return Array.from(new Map(rows.map((row) => [row.provider_asset_id, row])).values())
}

function uniqueMovements(rows: NormalizedMovement[]) {
  return Array.from(new Map(rows.map((row) => [row.external_movement_id, row])).values())
}
