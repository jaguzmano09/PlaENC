import 'server-only'

const MCP_URL = 'https://mcp.trii.ws/mcp'
const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26']
const DISALLOWED_TOOL = /(order|cancel|trade|buy|sell|place|create|execute|transfer)/i
const READ_TOOL = /(portfolio|balance|holding|position|profit|movement|transaction|account)/i
const READ_SCOPES = new Set(['balance:read', 'portfolio:read', 'movements:read'])

export type TriiTokens = { access_token: string; refresh_token: string | null; expires_at: number | null }
export type NormalizedPosition = { provider_asset_id: string; asset_name: string; asset_type: 'stock' | 'etf' | 'crypto' | 'fixed_income' | 'real_estate' | 'cash' | 'other'; ticker: string | null; quantity: number; cost_basis: number | null; current_value: number | null; currency_code: string }
export type NormalizedMovement = { external_movement_id: string; movement_type: 'buy' | 'sell' | 'dividend' | 'deposit' | 'withdrawal' | 'fee' | 'other'; asset_name: string | null; ticker: string | null; quantity: number | null; amount: number | null; currency_code: string; occurred_at: string }

export async function refreshTriiTokens(tokens: TriiTokens, grantedScopes: string[]): Promise<TriiTokens> {
  if (!tokens.expires_at || tokens.expires_at > Date.now() + 60_000) return tokens
  if (!tokens.refresh_token) throw new Error('trii_reconnect_required')
  const response = await fetch('https://connect.trii.ws/oauth2/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(12_000),
    body: new URLSearchParams({ grant_type: 'refresh_token', client_id: 'https://plaenc.vercel.app/.well-known/oauth-client.json', refresh_token: tokens.refresh_token, resource: 'https://mcp.trii.ws/mcp' }),
  })
  if (!response.ok) throw new Error(response.status === 400 || response.status === 401 ? 'trii_reconnect_required' : 'trii_provider_unavailable')
  const next = await response.json() as { access_token?: string; refresh_token?: string; expires_in?: number; token_type?: string; scope?: string }
  if (!next.access_token || next.token_type?.toLowerCase() !== 'bearer') throw new Error('trii_reconnect_required')
  const nextScopes = next.scope?.split(/\s+/).filter(Boolean)
  if (nextScopes && (!isReadOnlyGrant(nextScopes) || !nextScopes.includes('portfolio:read')
    || nextScopes.some((scope) => !grantedScopes.includes(scope)))) throw new Error('trii_reconnect_required')
  return { access_token: next.access_token, refresh_token: next.refresh_token ?? tokens.refresh_token, expires_at: next.expires_in ? Date.now() + next.expires_in * 1000 : null }
}

export async function revokeTriiGrant(token: string) {
  const response = await fetch('https://connect.trii.ws/oauth2/revoke', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, cache: 'no-store', signal: AbortSignal.timeout(8_000),
    body: new URLSearchParams({ token, client_id: 'https://plaenc.vercel.app/.well-known/oauth-client.json' }),
  })
  return response.ok
}

export async function fetchTriiPortfolio(tokens: TriiTokens, scopes: string[]) {
  const headers = { Authorization: `Bearer ${tokens.access_token}`, Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' }
  const initialized = await mcpRequest('initialize', { protocolVersion: PROTOCOL_VERSIONS[0], capabilities: {}, clientInfo: { name: 'PlaENC', version: '1.0.0' } }, headers, 1)
  const version = initialized.result?.protocolVersion
  if (typeof version !== 'string' || !PROTOCOL_VERSIONS.includes(version)) throw new Error('trii_initialize_failed')
  const sessionId = initialized.sessionId
  const sessionHeaders = { ...headers, 'MCP-Protocol-Version': version, ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}) }
  await mcpNotification('notifications/initialized', sessionHeaders)
  const listed = await mcpRequest('tools/list', {}, sessionHeaders, 2)
  const tools = Array.isArray(listed.result?.tools)
    ? listed.result.tools.filter((tool): tool is McpTool => !!tool && typeof tool === 'object' && 'name' in tool && typeof tool.name === 'string')
    : []
  const granted = new Set(scopes)
  const readable = tools.filter((tool) => READ_TOOL.test(tool.name) && !DISALLOWED_TOOL.test(tool.name)
    && (!Array.isArray(tool.required) || tool.required.length === 0)
    && (!Array.isArray(tool.inputSchema?.required) || tool.inputSchema.required.length === 0))
  if (!readable.length) throw new Error('trii_read_tools_unavailable')

  const positions: NormalizedPosition[] = []
  const movements: NormalizedMovement[] = []
  let portfolioRead = false
  let callId = 10
  for (const tool of readable) {
    if (tool.name.match(/portfolio|holding|position/i)) {
      if (!granted.has('portfolio:read')) continue
      try {
        const result = await mcpRequest('tools/call', { name: tool.name, arguments: {} }, sessionHeaders, callId++)
        const recognized = collectRows(result.result, positions, movements)
        portfolioRead = portfolioRead || recognized
      } catch (error) {
        if (error instanceof Error && error.message.startsWith('trii_')) throw error
        throw new Error('trii_portfolio_format_unavailable')
      }
    } else if (/movement|transaction/i.test(tool.name)) {
      if (!granted.has('movements:read')) continue
      try {
        const result = await mcpRequest('tools/call', { name: tool.name, arguments: {} }, sessionHeaders, callId++)
        collectRows(result.result, positions, movements)
      } catch { /* Activity is supplemental; do not lose a valid holdings snapshot. */ }
    }
  }
  if (!portfolioRead) throw new Error('trii_portfolio_format_unavailable')
  return { positions, movements: granted.has('movements:read') ? movements : [], capturedAt: new Date().toISOString() }
}

type McpTool = { name: string; inputSchema?: { required?: string[] }; required?: string[] }
type McpResponse = { result?: { tools?: unknown; [key: string]: unknown }; error?: unknown; sessionId: string | null }

async function mcpRequest(method: string, params: Record<string, unknown>, headers: Record<string, string>, id: number) {
  let response: Response
  try {
    response = await fetch(MCP_URL, { method: 'POST', headers, cache: 'no-store', signal: AbortSignal.timeout(10_000), body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) })
  } catch {
    console.warn('Trii MCP request failed', { phase: method, reason: 'network_or_timeout' })
    throw new Error('trii_provider_unavailable')
  }
  if (!response.ok) {
    if (method === 'initialize' && response.status === 400) {
      const body = await response.text().catch(() => '')
      const reason = ['version', 'session', 'origin', 'params', 'scope', 'token', 'header'].find(key => body.toLowerCase().includes(key)) ?? 'unknown'
      console.warn('Trii MCP request failed', { phase: method, status: 400, reason })
      throw new Error('trii_initialize_failed')
    }
    console.warn('Trii MCP request failed', { phase: method, status: response.status })
    throw new Error(response.status === 401 ? 'trii_reconnect_required' : 'trii_provider_unavailable')
  }
  const body = await response.text()
  let payload: Record<string, unknown>
  try { payload = parseMcpBody(body, id) } catch {
    console.warn('Trii MCP request failed', { phase: method, reason: 'invalid_protocol_response' })
    throw new Error('trii_provider_unavailable')
  }
  if (payload.error) {
    console.warn('Trii MCP request failed', { phase: method, reason: 'provider_protocol_error' })
    throw new Error('trii_provider_unavailable')
  }
  return { ...payload, sessionId: response.headers.get('mcp-session-id') } as McpResponse
}

async function mcpNotification(method: string, headers: Record<string, string>) {
  let response: Response
  try {
    response = await fetch(MCP_URL, { method: 'POST', headers, cache: 'no-store', signal: AbortSignal.timeout(12_000), body: JSON.stringify({ jsonrpc: '2.0', method }) })
  } catch {
    console.warn('Trii MCP notification failed', { phase: method, reason: 'network_or_timeout' })
    throw new Error('trii_provider_unavailable')
  }
  if (!response.ok && response.status !== 202) {
    console.warn('Trii MCP notification failed', { phase: method, status: response.status })
    throw new Error('trii_provider_unavailable')
  }
}

function parseMcpBody(body: string, id: number): Record<string, unknown> {
  const jsonCandidates = /^data:/m.test(body)
    ? body.split(/\r?\n\r?\n/).map(event => event.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n'))
    : [body]
  for (const candidate of jsonCandidates) {
    try {
      const parsed: unknown = JSON.parse(candidate)
      if (parsed && typeof parsed === 'object' && 'id' in parsed && parsed.id === id && 'jsonrpc' in parsed && parsed.jsonrpc === '2.0') return parsed as Record<string, unknown>
    } catch { /* Try the next SSE data record. */ }
  }
  throw new Error('trii_provider_unavailable')
}

function collectRows(payload: unknown, positions: NormalizedPosition[], movements: NormalizedMovement[]) {
  const parsed = parseStructuredPayload(payload)
  if (parsed === null || parsed === undefined) return false
  const positionCountBefore = positions.length
  for (const row of findRows(parsed)) {
    const movement = normalizeMovement(row)
    if (movement) { movements.push(movement); continue }
    const position = normalizePosition(row)
    if (position) positions.push(position)
  }
  // An arbitrary response object is not evidence of a successfully decoded portfolio.
  return positions.length > positionCountBefore || (Array.isArray(parsed) && parsed.length === 0)
}

function parseStructuredPayload(payload: unknown): unknown {
  if (typeof payload === 'string') {
    try { return JSON.parse(payload) } catch { return null }
  }
  if (!payload || typeof payload !== 'object') return payload
  const record = payload as Record<string, unknown>
  if (record.structuredContent) return parseStructuredPayload(record.structuredContent)
  if (Array.isArray(record.content)) {
    return record.content.map((block) => typeof block === 'object' && block !== null && 'text' in block ? parseStructuredPayload((block as { text: unknown }).text) : block)
  }
  return payload
}

function findRows(value: unknown, depth = 0): Record<string, unknown>[] {
  if (depth > 5 || !value || typeof value !== 'object') return []
  if (Array.isArray(value)) {
    return value.flatMap((item) => findRows(item, depth + 1))
  }
  const record = value as Record<string, unknown>
  for (const key of ['positions', 'holdings', 'balances', 'assets', 'movements', 'transactions', 'items', 'data', 'portfolio']) {
    if (key in record) {
      const rows = findRows(record[key], depth + 1)
      if (rows.length) return rows
    }
  }
  if (['assetName', 'asset_name', 'name', 'instrument', 'ticker', 'symbol'].some((key) => key in record)) return [record]
  return []
}

function firstString(row: Record<string, unknown>, keys: string[]) {
  for (const key of keys) if (typeof row[key] === 'string' && (row[key] as string).trim()) return (row[key] as string).trim()
  return null
}

function firstNumber(row: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = row[key]
    const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
    if (Number.isFinite(number) && number >= 0) return number
  }
  return null
}

function normalizeMovement(row: Record<string, unknown>): NormalizedMovement | null {
  const id = firstString(row, ['id', 'movementId', 'movement_id', 'externalId', 'orderId', 'reference'])
  const typeRaw = (firstString(row, ['type', 'movementType', 'movement_type', 'side', 'action']) ?? '').toLowerCase()
  const date = firstString(row, ['occurredAt', 'occurred_at', 'executedAt', 'createdAt', 'date', 'timestamp'])
  const currency = firstString(row, ['currency', 'currencyCode', 'currency_code'])?.toUpperCase()
  if (!id || !date || !Number.isFinite(Date.parse(date)) || !currency || !/^[A-Z]{3,8}$/.test(currency)) return null
  const movementType: NormalizedMovement['movement_type'] = /buy|compra/.test(typeRaw) ? 'buy'
    : /sell|venta/.test(typeRaw) ? 'sell' : /dividend/.test(typeRaw) ? 'dividend'
      : /deposit|dep[oó]sito/.test(typeRaw) ? 'deposit' : /withdraw|retiro/.test(typeRaw) ? 'withdrawal'
        : /fee|comisi[oó]n/.test(typeRaw) ? 'fee' : 'other'
  return { external_movement_id: id, movement_type: movementType, asset_name: firstString(row, ['assetName', 'asset_name', 'name', 'instrument']), ticker: firstString(row, ['ticker', 'symbol', 'symbolCode']), quantity: firstNumber(row, ['quantity', 'shares', 'units']), amount: firstNumber(row, ['amount', 'totalAmount', 'value']), currency_code: currency, occurred_at: new Date(date).toISOString() }
}

function normalizePosition(row: Record<string, unknown>): NormalizedPosition | null {
  const name = firstString(row, ['assetName', 'asset_name', 'name', 'instrument', 'description', 'ticker', 'symbol'])
  const quantity = firstNumber(row, ['quantity', 'shares', 'units', 'balance'])
  const value = firstNumber(row, ['currentValue', 'current_value', 'marketValue', 'market_value', 'totalValue', 'total_value'])
  const currency = firstString(row, ['currency', 'currencyCode', 'currency_code', 'currencySymbol'])
  if (!name || quantity === null || value === null || !currency || !/^[A-Z]{3,8}$/i.test(currency)) return null
  const ticker = firstString(row, ['ticker', 'symbol', 'symbolCode'])
  const providerId = firstString(row, ['id', 'assetId', 'asset_id', 'instrumentId', 'instrument_id']) ?? ticker ?? name
  const type = (firstString(row, ['assetType', 'asset_type', 'type', 'kind']) ?? '').toLowerCase()
  const assetType: NormalizedPosition['asset_type'] = /etf|fondo/.test(type) ? 'etf' : /crypto|cripto/.test(type) ? 'crypto'
    : /bond|fixed|renta/.test(type) ? 'fixed_income' : /cash|efectivo|balance/.test(type) ? 'cash'
      : /stock|equity|accion|acción/.test(type) || ticker ? 'stock' : 'other'
  return { provider_asset_id: providerId.slice(0, 160), asset_name: name.slice(0, 160), asset_type: assetType, ticker: ticker?.slice(0, 24) ?? null, quantity, cost_basis: firstNumber(row, ['averageCost', 'average_cost', 'costBasis', 'cost_basis', 'averagePrice']), current_value: value, currency_code: currency.toUpperCase().slice(0, 8) }
}

export function isReadOnlyGrant(scopes: string[]) {
  return scopes.length > 0 && scopes.every((scope) => READ_SCOPES.has(scope))
}
