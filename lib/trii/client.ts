import 'server-only'

const MCP_URL = 'https://mcp.trii.ws/mcp'
const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26']
const READ_SCOPES = new Set(['balance:read', 'portfolio:read', 'movements:read', 'market:read'])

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
  const tools = new Map<string, McpTool>()
  let cursor: string | undefined
  for (let page = 0; page < 8; page++) {
    const listed = await mcpRequest('tools/list', cursor ? { cursor } : {}, sessionHeaders, 2 + page)
    if (!Array.isArray(listed.result?.tools)) throw new Error('trii_provider_unavailable')
    for (const tool of listed.result.tools) {
      if (typeof tool?.name === 'string') tools.set(tool.name, tool)
    }
    const next = listed.result.nextCursor
    if (!next) break
    if (typeof next !== 'string' || next === cursor || page === 7) throw new Error('trii_provider_unavailable')
    cursor = next
  }
  if (scopes.includes('market:read')) {
    const quoteTools = Array.from(tools.values()).filter(tool => readKind(tool.name) === 'market')
    const safeName = (name: string) => /^[a-z][a-z0-9_.-]{0,64}$/i.test(name) ? name : '?'
    console.info('Trii market tools', JSON.stringify(quoteTools.map(tool => ({
      name: safeName(tool.name), required: (tool.inputSchema?.required ?? tool.required ?? []).slice(0, 8).map(safeName),
    }))))
  }
  const granted = new Set(scopes)
  const readable: ReadableTool[] = Array.from(tools.values()).flatMap(tool => {
    const kind = readKind(tool.name)
    if (!kind || !granted.has(kind + ':read') || tool.annotations?.readOnlyHint === false || tool.annotations?.destructiveHint) return []
    const args: Record<string, unknown> = {}
    const deferred: DeferredArg[] = []
    for (const key of [...(tool.required ?? []), ...(tool.inputSchema?.required ?? [])]) {
      if (!/^[a-z][a-z0-9_]{0,48}$/i.test(key) || /token|password|secret|cursor|account|user/i.test(key)) return []
      const field = tool.inputSchema?.properties?.[key]
      if (isTextPromptKey(key) && field && !field.enum && field.const === undefined && field.default === undefined) {
        if (field.type === 'string') {
          args[key] = discoveryContext(kind)
          deferred.push({ key, kind: 'text' })
        } else if (field.type === 'object' && !field.required?.length) args[key] = {}
        else {
          console.warn('Trii context schema', { object: field.type === 'object', required: field.required?.filter(k => /^[a-z_]{1,40}$/i.test(k)).slice(0, 8) })
          return []
        }
        continue
      }
      if (kind === 'market' && isSymbolListKey(key) && field && !field.enum && field.const === undefined && field.default === undefined) {
        if (field.type === 'array' || field.type === 'string') {
          args[key] = field.type === 'array' ? [] : ''
          deferred.push({ key, kind: 'symbols', type: field.type })
          continue
        }
      }
      const value = field?.const ?? field?.default ?? (field?.enum?.length === 1 ? field.enum[0] : undefined)
      if (typeof value !== 'string' && typeof value !== 'boolean' && typeof value !== 'number') return []
      args[key] = value
    }
    return [{ name: tool.name, kind, args, deferred }]
  })
  if (!readable.some(tool => tool.name === 'get_stock_positions') || (granted.has('balance:read') && tools.has('get_fund_balances') && !readable.some(tool => tool.name === 'get_fund_balances'))) {
    const identifier = (name: string) => /^[a-z][a-z_.-]{0,64}$/i.test(name) ? name : '?'
    console.warn('Trii MCP discovery', JSON.stringify(Array.from(tools.values()).slice(0, 40).map(tool => ({
      name: identifier(tool.name), required: (tool.inputSchema?.required ?? tool.required ?? []).slice(0, 10).map(identifier),
    }))))
    throw new Error('trii_read_tools_unavailable')
  }

  const positions: NormalizedPosition[] = []
  const movements: NormalizedMovement[] = []
  let portfolioRead = false
  let incomplete = false
  let callId = 10

  // Holdings must be resolved before market quotes: quote context is derived from
  // the imported positions, and quote tools may appear earlier in the catalogue.
  for (const tool of readable) {
    if (tool.kind !== 'portfolio' && tool.kind !== 'balance') continue
    if (!granted.has('portfolio:read')) continue
    try {
      const result = await mcpRequest('tools/call', { name: tool.name, arguments: tool.args }, sessionHeaders, callId++)
      if (result.result?.isError) throw new Error('trii_provider_unavailable')
      const raw = parseStructuredPayload(result.result)
      const payload = Array.isArray(raw) && raw.length === 1 ? raw[0] : raw
      const rows = extractHoldings(payload, tool.kind === 'balance')
      if (!rows) {
        console.warn('Trii holdings format', safeToolName(tool.name))
        incomplete = true
        continue
      }
      positions.push(...rows)
      portfolioRead = true
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('trii_')) throw error
      throw new Error('trii_portfolio_format_unavailable')
    }
  }
  if (!portfolioRead || incomplete) throw new Error('trii_portfolio_format_unavailable')

  if (granted.has('market:read') && positions.length) {
    // Funds are not stock quotes. Sending a fund name to a stock quote tool can
    // invalidate the whole response and overwrite a broker-reported balance.
    const quotable = positions.filter(isQuotable)
    if (quotable.length) {
      for (const tool of readable) {
        if (tool.kind !== 'market') continue
        try {
          const result = await mcpRequest('tools/call', { name: tool.name, arguments: materializeArgs(tool, quotable) }, sessionHeaders, callId++)
          if (result.result?.isError) {
            console.warn('Trii quotes unavailable', { tool: safeToolName(tool.name), reason: 'provider_tool_error' })
            continue
          }
          const quotes = applyTriiQuotes(parseStructuredPayload(result.result), quotable)
          console.info('Trii quotes', JSON.stringify({ tool: safeToolName(tool.name), applied: quotes.applied }))
        } catch {
          console.warn('Trii quotes unavailable', { tool: safeToolName(tool.name), reason: 'call_failed' })
        }
      }
    }
  }

  if (granted.has('movements:read')) {
    for (const tool of readable) {
      if (tool.kind !== 'movements') continue
      try {
        const result = await mcpRequest('tools/call', { name: tool.name, arguments: tool.args }, sessionHeaders, callId++)
        if (!result.result?.isError) collectRows(result.result, [], movements)
      } catch { /* Activity is supplemental; do not lose a valid holdings snapshot. */ }
    }
  }

  return { positions, movements, capturedAt: new Date().toISOString() }
}

type McpTool = {
  name: string
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean }
  inputSchema?: { required?: string[]; properties?: Record<string, { default?: unknown; type?: string; required?: string[]; const?: unknown; enum?: unknown[] }> }
  required?: string[]
}

type ReadKind = 'portfolio' | 'balance' | 'movements' | 'market'
type DeferredArg = { key: string; kind: 'text' | 'symbols'; type?: string }
type ReadableTool = { name: string; kind: ReadKind; args: Record<string, unknown>; deferred: DeferredArg[] }

function readKind(name: string): ReadKind | null {
  if (name === 'get_stock_positions') return 'portfolio'
  if (name === 'get_fund_balances') return 'balance'
  if (name === 'list_movements') return 'movements'
  if (/(quote|price|market_data|marketdata|stock_price|stock_quote|market_snapshot|cotizacion|cotizaciones|precio|precios)/i.test(name)
    && !/(order|trade|buy|sell|create|cancel|simulate|history|status|session)/i.test(name)) return 'market'
  return null
}

function isTextPromptKey(key: string) {
  return /^(context|query|prompt|question|instruction)$/i.test(key)
}

function isSymbolListKey(key: string) {
  return /^(symbols|tickers|instruments|stock_symbols)$/i.test(key)
}

function isQuotable(position: NormalizedPosition) {
  return !position.provider_asset_id.startsWith('trii:fund:')
    && (position.asset_type === 'stock' || position.asset_type === 'etf')
}

function safeToolName(name: string) {
  return /^[a-z][a-z0-9_.-]{0,64}$/i.test(name) ? name : '?'
}

function discoveryContext(kind: ReadKind) {
  if (kind === 'portfolio') return 'Consulta mis posiciones actuales de acciones. Para cada acción incluye mercado (local o Estados Unidos), nombre, ticker o símbolo bursátil exacto, cantidad de acciones, moneda, precio de mercado actual por acción, valor total actual de la posición y fecha u hora de cotización. Usa exclusivamente información disponible en Trii. Si el precio o el valor no está disponible, déjalo indicado como no disponible. No inventes ni estimes precios.'
  if (kind === 'balance') return 'Consulta mis fondos actuales con saldo, moneda y fecha de valoración disponibles en Trii. No inventes datos.'
  if (kind === 'market') return 'Consulta en Trii las cotizaciones actuales de las acciones de mi portafolio. Devuelve para cada una símbolo exacto, mercado local o Estados Unidos, moneda, último precio negociado y fecha/hora de cotización. Solicito solo lectura. No inventes valores.'
  return 'Consulta mis movimientos e inversiones en Trii para actualizar mi portafolio.'
}

function materializeArgs(tool: ReadableTool, positions: NormalizedPosition[]) {
  if (tool.kind !== 'market' || !tool.deferred.length) return tool.args
  const args = { ...tool.args }
  for (const deferred of tool.deferred) {
    if (deferred.kind === 'text') {
      args[deferred.key] = 'Consulta en Trii las cotizaciones actuales de estas acciones. Devuelve símbolo exacto, mercado, moneda, último precio y fecha/hora. No inventes datos: '
        + positions.map(position => `${position.ticker ?? position.asset_name} (${position.currency_code}; ${position.provider_asset_id.includes(':us:') ? 'US' : 'local'})`).join('; ')
      continue
    }
    const symbols = Array.from(new Set(positions.flatMap(position => [position.ticker, position.asset_name]).filter((value): value is string => Boolean(value))))
    args[deferred.key] = deferred.type === 'string' ? symbols.join(',') : symbols
  }
  return args
}

function applyTriiQuotes(payload: unknown, positions: NormalizedPosition[]) {
  let applied = 0
  const visit = (value: unknown, depth: number) => {
    if (depth > 6 || !value || typeof value !== 'object') return
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1)
      return
    }
    const row = value as Record<string, unknown>
    const symbol = firstString(row, ['ticker', 'symbol', 'stock', 'asset', 'instrument', 'name', 'symbolCode', 'symbol_code', 'stockSymbol', 'stock_symbol', 'code'])
    const currency = firstString(row, ['currency', 'currency_code', 'currencyCode', 'moneda'])?.toUpperCase()
    const market = firstString(row, ['market', 'exchange', 'country', 'marketId', 'market_id', 'countryCode', 'country_code'])?.toLowerCase()
    const price = firstNumber(row, ['lastPrice', 'last_price', 'marketPrice', 'market_price', 'currentPrice', 'current_price', 'unitPrice', 'unit_price', 'pricePerShare', 'price_per_share', 'price', 'last', 'close', 'closePrice', 'close_price', 'quote'])
    const observedAt = firstTimestamp(row, ['timestamp', 'asOf', 'as_of', 'quotedAt', 'quoted_at', 'updatedAt', 'updated_at', 'date', 'dateTime', 'datetime'])
    if (symbol && price !== null && price > 0 && isFreshQuote(observedAt)) {
      const keys = symbolKeys(symbol)
      const candidates = positions.filter(position => {
        const names = [position.ticker, position.asset_name].filter(Boolean).flatMap(value => Array.from(symbolKeys(value!)))
        if (!names.some(name => keys.has(name))) return false
        if (currency && position.currency_code !== currency) return false
        if (market && !marketMatchesPosition(position, market)) return false
        return true
      })
      if (candidates.length === 1) {
        candidates[0].current_value = price * candidates[0].quantity
        applied++
      }
    }
    for (const [key, child] of Object.entries(row)) {
      if (['quotes', 'prices', 'data', 'results', 'items', 'stocks', 'local', 'us', 'assets', 'instruments', 'marketData', 'market_data'].includes(key.toLowerCase())) visit(child, depth + 1)
    }
  }
  visit(payload, 0)
  return { applied }
}

function symbolKeys(value: string) {
  const keys = new Set<string>()
  const add = (candidate: string) => {
    const normalized = candidate.toLowerCase().replace(/[^a-z0-9]/g, '')
    if (normalized) keys.add(normalized)
  }
  add(value)
  add(value.replace(/\.[a-z]{1,4}$/i, ''))
  return keys
}

function marketMatchesPosition(position: NormalizedPosition, market: string) {
  const isUs = position.provider_asset_id.includes(':us:')
  if (/(^|[^a-z])(us|usa|eeuu|united states|estados unidos|nyse|nasdaq|amex|arca|otc|bats)([^a-z]|$)/.test(market)) return isUs
  if (/(^|[^a-z])(local|colombia|colombian|bvc|bogota|bolsa de valores de colombia|co)([^a-z]|$)/.test(market)) return !isUs
  return true
}

function firstTimestamp(row: Record<string, unknown>, keys: string[]): string | number | null {
  for (const key of keys) {
    const value = row[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number' && Number.isFinite(value)) return value
  }
  return null
}

function isFreshQuote(observedAt: string | number | null) {
  if (observedAt === null) return true
  const parsed = typeof observedAt === 'number'
    ? (observedAt > 1e12 ? observedAt : observedAt > 1e9 ? observedAt * 1000 : NaN)
    : Date.parse(observedAt)
  if (!Number.isFinite(parsed)) return false
  const age = Date.now() - parsed
  return age >= 0 && age <= 7 * 86_400_000
}

function extractHoldings(payload: unknown, fund: boolean, depth = 0): NormalizedPosition[] | null {
  if (depth > 5 || !payload || typeof payload !== 'object') return null
  if (Array.isArray(payload)) {
    const rows: NormalizedPosition[] = []
    for (const item of payload) {
      const part = extractHoldings(item, fund, depth + 1)
      if (!part) return null
      rows.push(...part)
    }
    return rows
  }
  const row = payload as Record<string, unknown>
  if (row.has_more || row.hasMore || row.next_cursor || row.nextCursor || row.error) return null
  if (!fund && ('local' in row || 'us' in row)) {
    const positions: NormalizedPosition[] = []
    for (const market of ['local', 'us']) {
      const entries = row[market]
      if (!Array.isArray(entries)) return null
      for (const entry of entries) {
        if (!entry || typeof entry.stock !== 'string' || !entry.stock.trim() || entry.stock.length > 140
          || typeof entry.quantity !== 'number' || !Number.isFinite(entry.quantity) || entry.quantity < 0
          || typeof entry.currency !== 'string' || !/^[A-Za-z]{3,8}$/.test(entry.currency)) return null
        const stock = entry.stock.trim()
        const currency = entry.currency.toUpperCase()
        const reportedValue = firstNumber(entry, ['market_value', 'current_value', 'marketValue', 'total_market_value', 'position_value'])
        const unitPrice = firstNumber(entry, ['unit_price', 'unitPrice', 'price_per_share', 'pricePerShare', 'market_price', 'marketPrice', 'last_price', 'lastPrice', 'current_price', 'currentPrice', 'price'])
        positions.push({
          provider_asset_id: ['trii', market, stock, currency].join(':'),
          asset_name: stock, ticker: stock.length <= 24 ? stock : null, asset_type: 'stock',
          quantity: entry.quantity, currency_code: currency, cost_basis: null,
          // Prefer a broker-reported position total. Only derive it from an explicit
          // per-share price and the reported quantity; never guess a missing price.
          current_value: reportedValue ?? (unitPrice !== null && unitPrice > 0 ? unitPrice * entry.quantity : null),
        })
      }
    }
    return positions
  }
  for (const key of ['data','result','results','positions','stock_positions','stockPositions','stocks','holdings','funds','fund_balances','fundBalances','balances','items','assets','portfolio','investments','fondos','acciones','posiciones']) {
    if (key in row && typeof row[key] === 'object') return extractHoldings(row[key], fund, depth + 1)
  }
  const amount = firstNumber(row, ['current_value','currentValue','total_market_value','position_value','market_value','total_value','totalValue','marketValue','balance','amount','total_balance','saldo','valor'])
  const units = firstNumber(row, ['quantity','units','shares','total_shares','participations','stock_quantity','cantidad'])
  const unitPrice = firstNumber(row, ['unit_price','unitPrice','price_per_share','pricePerShare','market_price','marketPrice','last_price','lastPrice','current_price','currentPrice','price'])
  const derivedStockValue = !fund && units !== null && unitPrice !== null && unitPrice > 0 ? unitPrice * units : undefined
  const position = normalizePosition({
    ...row,
    asset_name: row.asset_name ?? row.stock_name ?? row.fund_name ?? row.company_name ?? row.fundName ?? row.nombre,
    currency: row.currency ?? row.moneda,
    quantity: units ?? (fund && amount !== null ? 1 : undefined),
    current_value: row.current_value ?? row.total_market_value ?? row.position_value ?? (fund ? amount : derivedStockValue),
    asset_type: row.asset_type ?? row.assetType ?? (fund ? 'fund' : 'stock'),
    id: row.id ?? row.stock_id ?? row.fund_id,
  })
  if (!position || position.quantity <= 0) return null
  if (fund && units === null) {
    position.quantity = 0
    position.cost_basis = null
  }
  if (fund) {
    position.asset_type = 'other'
    position.provider_asset_id = ('trii:fund:' + position.provider_asset_id).slice(0, 160)
  }
  return [position]
}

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
    if (!record.content.length) return null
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
  const quantity = firstNumber(row, ['quantity', 'shares', 'units'])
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
