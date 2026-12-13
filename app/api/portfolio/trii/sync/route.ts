import { refreshFunds, refreshShares } from '@/lib/portfolio/linked-prices'
import { randomUUID } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { hasValidCronAuthorization } from '@/lib/security/cron-auth'
import { hasValidPortfolioCronSignature } from '@/lib/security/portfolio-cron-auth'
import { getTrustedSiteOrigin } from '@/lib/site-origin'
import { decryptTriiTokens, encryptTriiTokens } from '@/lib/trii/vault'
import type { NormalizedMovement, NormalizedPosition, TriiTokens } from '@/lib/trii/client'
import { portfolioProviderAdapters } from '@/lib/portfolio/provider-adapters'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Connection = { id: string; user_id: string; provider: string; broker_name: string; token_ciphertext: string; granted_scopes: string[]; updated_at: string }
type SyncResult = { ok: true; skipped?: 'sync_in_progress' | 'sync_throttled' } | { ok: false; code: string }

export async function POST(request: NextRequest) {
  const origin = getTrustedSiteOrigin(request.url)
  if (!origin || request.headers.get('origin') !== origin) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(new URL('/login', origin), 303)

  const service = createServiceRoleClient()
  const { data, error } = await service.from('portfolio_provider_connections')
    .select('id, user_id, provider, broker_name, token_ciphertext, granted_scopes, updated_at')
    .eq('user_id', user.id).eq('provider', 'trii').eq('broker_name', 'Trii').maybeSingle()
  if (error || !data) return NextResponse.redirect(new URL('/inversiones?trii=not_connected', origin), 303)

  const result = await syncConnection(service, data as Connection, true)
  const status = result.ok ? result.skipped ?? 'synced' : result.code
  const response = NextResponse.redirect(new URL(`/inversiones?trii=${encodeURIComponent(status)}`, origin), 303)
  response.cookies.set('trii_diag', '', { httpOnly: true, maxAge: 0, path: '/inversiones', sameSite: 'lax', secure: process.env.NODE_ENV === 'production' })
  return response
}

export async function GET(request: NextRequest) {
  const bearerSecret = process.env.CRON_SECRET
  const bearerValid = bearerSecret ? hasValidCronAuthorization(request.headers.get('authorization'), bearerSecret) : false
  if (!bearerValid && !verifyPortfolioCronRequest(request)) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const service = createServiceRoleClient()
  const { data, error } = await service.from('portfolio_provider_connections')
    .select('id, user_id, provider, broker_name, token_ciphertext, granted_scopes, updated_at')
    .order('last_sync_at', { ascending: true, nullsFirst: true })
    .order('connected_at', { ascending: true })
  if (error) return NextResponse.json({ error: 'Portfolio sync unavailable' }, { status: 500 })

  const funds = refreshFunds(service).catch(() => false)
  let succeeded = 0
  let failed = 0
  let skipped = 0
  let processed = 0
  const connections = (data ?? []) as Connection[]
  const deadline = Date.now() + 45_000
  while (processed < connections.length && Date.now() < deadline) {
    const batch = connections.slice(processed, processed + 2)
    const results = await Promise.all(batch.map((connection) => syncConnection(service, connection, false)))
    for (const result of results) {
      if (result.ok && result.skipped) skipped++
      else if (result.ok) succeeded++
      else failed++
    }
    processed += batch.length
  }
  return NextResponse.json({ funds: await funds, ok: failed === 0, processed, succeeded, failed, skipped, deferred: connections.length - processed })
}

function verifyPortfolioCronRequest(request: NextRequest) {
  return hasValidPortfolioCronSignature(
    request.headers.get('x-portfolio-cron-timestamp'),
    request.headers.get('x-portfolio-cron-signature'),
    process.env.PORTFOLIO_CRON_HMAC_SECRET,
  )
}

async function syncConnection(service: ReturnType<typeof createServiceRoleClient>, connection: Connection, force: boolean): Promise<SyncResult> {
  const lockToken = randomUUID()
  let claimed = false
  let succeeded = false
  let failureCode = 'sync_error'
  try {
    const { data, error } = await service.rpc('try_claim_portfolio_sync', {
      p_connection_id: connection.id,
      p_lock_token: lockToken,
      p_force: force,
      p_min_interval_seconds: force ? 60 : 300,
      p_lease_seconds: 75,
    })
    if (error) return { ok: false, code: 'sync_error' }
    if (!data) {
      const { data: current } = await service.from('portfolio_provider_connections')
        .select('sync_locked_until').eq('id', connection.id).maybeSingle()
      const lockIsActive = current?.sync_locked_until && Date.parse(current.sync_locked_until) > Date.now()
      return { ok: true, skipped: lockIsActive ? 'sync_in_progress' : 'sync_throttled' }
    }
    claimed = true

    const original = decryptTriiTokens<TriiTokens>(connection.token_ciphertext)
    const adapter = portfolioProviderAdapters[connection.provider]
    if (!adapter) throw new Error('provider_not_available')
    const tokens = await adapter.refresh(original, connection.granted_scopes)
    if (JSON.stringify(tokens) !== JSON.stringify(original)) {
      const { data: saved, error: saveError } = await service.from('portfolio_provider_connections')
        .update({ token_ciphertext: encryptTriiTokens(tokens), updated_at: new Date().toISOString() })
        .eq('id', connection.id).eq('user_id', connection.user_id).eq('updated_at', connection.updated_at)
        .select('id').maybeSingle()
      if (saveError || !saved) throw new Error('sync_error')
    }

    const {data: requested} = await service.from('portfolio_positions')
      .select('pricing_key').eq('user_id',connection.user_id).like('pricing_key','trii:watch:%')
      .order('price_checked_at',{nullsFirst:true}).limit(8)
    const watch = (requested ?? []).map(row => row.pricing_key!).filter(Boolean)
    const imported = await adapter.readPortfolio(tokens, connection.granted_scopes, watch)
    const previous = await readPreviousQuotedPositions(service, connection)
    const positions = uniquePositions(imported.positions).map((position) => {
      const prior = previous.get(position.provider_asset_id)
      const priorPrice = prior?.unit_price
      const priorQuotedAt = prior?.quoted_at
      const canCompare = position.quoted_at !== null && position.quoted_at !== undefined && position.unit_price !== null && position.unit_price !== undefined
        && priorPrice !== null && priorPrice !== undefined && prior?.currency_code === position.currency_code
        && priorQuotedAt !== null && priorQuotedAt !== undefined && Date.now() - Date.parse(priorQuotedAt) <= 7 * 86_400_000
      const change = canCompare && priorPrice !== null && priorPrice !== undefined && priorPrice > 0
        ? ((position.unit_price! - priorPrice) / priorPrice) * 100
        : null
      return {
        ...position,
        change_pct: Number.isFinite(change) ? change : null,
        change_compared_at: change === null ? null : priorQuotedAt,
      }
    })

    const { data: snapshot, error: snapshotError } = await service.from('portfolio_snapshots')
      .insert({ user_id: connection.user_id, provider: connection.provider, broker_name: connection.broker_name, connection_id: connection.id, captured_at: imported.capturedAt })
      .select('id').single()
    if (snapshotError || !snapshot) throw new Error('sync_error')

    const snapshotId = snapshot.id
    const rows = positions.map((position) => ({ ...position, snapshot_id: snapshotId, user_id: connection.user_id }))
    const { error: positionsError } = rows.length
      ? await service.from('portfolio_snapshot_positions').insert(rows)
      : { error: null }
    if (positionsError) {
      await service.from('portfolio_snapshots').delete().eq('id', snapshotId).eq('user_id', connection.user_id)
      throw new Error('sync_error')
    }

    const movements = uniqueMovements(imported.movements).map((movement) => ({ ...movement, provider: connection.provider, broker_name: connection.broker_name, connection_id: connection.id, user_id: connection.user_id }))
    if (movements.length) {
      const { error: movementsError } = await service.from('portfolio_provider_movements').upsert(movements, { onConflict: 'connection_id,external_movement_id', ignoreDuplicates: true })
      if (movementsError) {
        await service.from('portfolio_snapshots').delete().eq('id', snapshotId).eq('user_id', connection.user_id)
        throw new Error('sync_error')
      }
    }

    if (connection.provider === 'trii' && !await refreshShares(service, connection.user_id, [...positions, ...imported.manualQuotes], watch).catch(() => false)) {
      console.warn('Manual share refresh incomplete')
    }
    succeeded = true
    return { ok: true }
  } catch (error) {
    const known = error instanceof Error && ['provider_not_available', 'trii_initialize_failed', 'trii_reconnect_required', 'trii_read_tools_unavailable', 'trii_portfolio_format_unavailable', 'trii_provider_unavailable', 'trii_vault_unavailable'].includes(error.message)
    const code = known && error instanceof Error ? error.message : 'sync_error'
    failureCode = code
    console.warn('Trii portfolio sync failed', { provider: connection.provider, code })
    return { ok: false, code }
  } finally {
    if (claimed) {
      await service.rpc('finish_portfolio_sync', {
        p_connection_id: connection.id,
        p_lock_token: lockToken,
        p_succeeded: succeeded,
        p_error_code: succeeded ? null : failureCode,
      })
    }
  }
}

async function readPreviousQuotedPositions(service: ReturnType<typeof createServiceRoleClient>, connection: Connection) {
  const previous = new Map<string, { unit_price: number | null; currency_code: string; quoted_at: string | null }>()
  const { data: snapshots } = await service.from('portfolio_snapshots')
    .select('id').eq('user_id', connection.user_id).eq('connection_id', connection.id)
    .order('captured_at', { ascending: false }).limit(8)
  const ids = (snapshots ?? []).map((snapshot) => snapshot.id)
  if (!ids.length) return previous
  const { data: rows } = await service.from('portfolio_snapshot_positions')
    .select('provider_asset_id, unit_price, currency_code, quoted_at').in('snapshot_id', ids)
    .not('unit_price', 'is', null).not('quoted_at', 'is', null).order('quoted_at', { ascending: false })
  for (const row of rows ?? []) {
    if (!previous.has(row.provider_asset_id)) previous.set(row.provider_asset_id, row)
  }
  return previous
}

function uniquePositions(rows: NormalizedPosition[]) {
  return Array.from(new Map(rows.map((row) => [row.provider_asset_id, row])).values())
}

function uniqueMovements(rows: NormalizedMovement[]) {
  return Array.from(new Map(rows.map((row) => [row.external_movement_id, row])).values())
}
