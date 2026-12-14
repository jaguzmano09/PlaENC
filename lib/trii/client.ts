import 'server-only'

const MCP_URL = 'https://mcp.trii.ws/mcp'
const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26']
const READ_SCOPES = new Set(['balance:read', 'portfolio:read', 'movements:read', 'market:read'])
// Marks a value derived from a per-share price rather than reported by the broker.
// The marker is non-enumerable so it never reaches the database or JSON output.
const DERIVED_VALUE = Symbol('triiDerivedValue')

export type TriiTokens = { access_token: string; refresh_token: string | null; expires_at: number | null }
export type NormalizedPosition = { provider_asset_id: string; asset_name: string; asset_type: 'stock' | 'etf' | 'crypto' | 'fixed_income' | 'real_estate' | 'cash' | 'other'; ticker: string | null; quantity: number; cost_basis: number | null; current_value: number | null; currency_code: string; unit_price?: number | null; price_source?: 'broker' | 'quote' | 'derived' | null; quote_delayed?: boolean | null; market_open?: boolean | null; quoted_at?: string | null; change_pct?: number | null; change_compared_at?: string | null }
export type NormalizedMovement = { external_movement_id: string; movement_type: 'buy' | 'sell' | 'dividend' | 'deposit' | 'withdrawal' | 'fee' | 'other'; asset_name: string | null; ticker: string | null; quantity: number | null; amount: number | null; currency_code: string; occurred_at: string }

// Bounded, non-financial sync diagnostics. They explain why a quote phase did or
// did not value positions without storing amounts, position names or tokens.
export type TriiQuoteDiagnostic = {
  tool: string
  required: string[]
  properties: string[]
  calls: number
  errors: number
  rows: number
  priced: number
  applied: number
  rejected: number
  rejections?: Record<string, number>
  skipped?: string
  keys?: string[]
}
export type TriiSyncDiagnostics = {
  version: 1
  generated_at: string
  positions: number
  quotable: number
  quoted: number
  marketTools: number
  tools: TriiQuoteDiagnostic[]
  catalog?: string[]
}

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

async function discoverReads(tokens: TriiTokens, scopes: string[]) {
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
    const quoteTools = Array.from(tools.values()).filter(tool => readKind(tool.name, tool.description) === 'market')
    const safeName = (name: string) => /^[a-z][a-z0-9_.-]{0,64}$/i.test(name) ? name : '?'
    console.info('Trii market tools', JSON.stringify(quoteTools.map(tool => ({
      name: safeName(tool.name), required: requiredToolArguments(tool).slice(0, 8).map(safeName),
      properties: Object.keys(tool.inputSchema?.properties ?? {}).slice(0, 10).map(safeName),
    }))))
  }
  const granted = new Set(scopes)
  const readable: ReadableTool[] = []
  for (const tool of Array.from(tools.values())) {
    const kind = readKind(tool.name, tool.description)
    const scopeKind = kind === 'cash' ? 'balance' : kind
    if (!kind || !granted.has(scopeKind + ':read') || tool.annotations?.readOnlyHint === false || tool.annotations?.destructiveHint) continue
    const requiredKeys = requiredToolArguments(tool)
    const propertyKeys = Object.keys(tool.inputSchema?.properties ?? {})
    if (kind === 'market') {
      // Market tools keep a plan instead of a single argument object: some expose
      // one symbol per call or require a market/country enum, so arguments are
      // materialized per imported position. Unsupported schemas stay visible in
      // diagnostics instead of disappearing from the catalog.
      const planned = planMarketArguments(tool, requiredKeys)
      readable.push({
        name: tool.name, kind, args: planned?.literalArgs ?? {}, deferred: [],
        marketPlans: planned?.plans ?? null, requiredKeys, propertyKeys, marketRegion: marketToolRegion(tool.name),
      })
      continue
    }
    const args: Record<string, unknown> = {}
    const deferred: DeferredArg[] = []
    let supported = true
    for (const key of requiredKeys) {
      const movementCursor = kind === 'movements' && isMovementCursorKey(key)
      if (!/^[a-z][a-z0-9_]{0,48}$/i.test(key) || /token|password|secret|account|user/i.test(key) || (/cursor/i.test(key) && !movementCursor)) {
        supported = false
        break
      }
      const field = tool.inputSchema?.properties?.[key]
      if (movementCursor && field?.type === 'string' && field.default === undefined && field.const === undefined) {
        args[key] = ''
        continue
      }
      if (isTextPromptKey(key) && field && !field.enum && field.const === undefined && field.default === undefined) {
        if (field.type === 'string') {
          args[key] = discoveryContext(kind)
          deferred.push({ key, kind: 'text' })
        } else if (field.type === 'object' && !field.required?.length) args[key] = {}
        else {
          console.warn('Trii context schema', { object: field.type === 'object', required: field.required?.filter((k: string) => /^[a-z_]{1,40}$/i.test(k)).slice(0, 8) })
          supported = false
          break
        }
        continue
      }
      const value = field?.const ?? field?.default ?? (field?.enum?.length === 1 ? field.enum[0] : undefined)
      if (typeof value !== 'string' && typeof value !== 'boolean' && typeof value !== 'number') {
        supported = false
        break
      }
      args[key] = value
    }
    if (supported) readable.push({ name: tool.name, kind, args, deferred, requiredKeys, propertyKeys })
  }
  return { readable, granted, tools, sessionHeaders }
}

async function requestPrice(key:string, marketTools:ReadableTool[], sessionHeaders:Record<string,string>, callId:number) {
  const match = /^trii:watch:(us|local):([A-Z][A-Z0-9.-]{0,13})$/.exec(key)
  if (!match) return null
  const [,region,ticker] = match
  const sample: NormalizedPosition = {
    provider_asset_id:key, asset_name:ticker, ticker, asset_type:'stock', quantity:1,
    current_value:null, cost_basis:null, currency_code:region === 'us' ? 'USD' : 'COP',
  }
  for (const tool of marketTools) {
    if (!tool.marketPlans || (tool.marketRegion && (tool.marketRegion==='us') !== (region==='us'))) continue
    const call=buildMarketCalls(tool,[sample])[0]
    if(!call)continue
    const symbolPlan=tool.marketPlans.find((plan):plan is Extract<MarketArgPlan,{kind:'symbols'}>=>plan.kind==='symbols')
    if(symbolPlan) {
      const supplied=call.args[symbolPlan.key]
      const values=Array.isArray(supplied)?supplied:[String(supplied??'')]
      if(!values.some(value=>String(value).trim().toUpperCase()===ticker))continue
    }
    try {
      const response=await mcpRequest('tools/call',{name:tool.name,arguments:call.args},sessionHeaders,callId++)
      if(response.result?.isError)continue
      const stats=applyTriiQuotes(parseStructuredPayload(response.result),[sample],new Date().toISOString())
      if(stats.applied===1)return sample
    } catch { continue }
  }
  return null
}

export async function previewTriiQuote(tokens:TriiTokens, scopes:string[], key:string) {
  const [quote]=await previewTriiQuotes(tokens,scopes,[key])
  return quote??null
}

export async function previewTriiQuotes(tokens:TriiTokens,scopes:string[],keys:string[]) {
  if(!scopes.includes('market:read'))return keys.map(()=>null)
  const {readable,sessionHeaders}=await discoverReads(tokens,['market:read'])
  const positions:(NormalizedPosition|null)[]=keys.map(key=>{
    const match=/^trii:watch:(us|local):([A-Z][A-Z0-9.-]{0,13})$/.exec(key)
    if(!match)return null
    const [,region,ticker]=match
    return {provider_asset_id:key,asset_name:ticker,ticker,asset_type:'stock' as const,quantity:1,current_value:null,cost_basis:null,currency_code:region==='us'?'USD':'COP'}
  })
  const valid=positions.filter((p):p is NonNullable<typeof p>=>p!==null)
  if(!valid.length)return keys.map(()=>null)
  for(const tool of readable.filter(item=>item.kind==='market'&&item.marketPlans)) {
    const eligible=valid.filter(p=>!tool.marketRegion||(tool.marketRegion==='us')===p.provider_asset_id.includes(':us:'))
    if(!eligible.length)continue
    for(const call of buildMarketCalls(tool,eligible)) {
      try {
        const response=await mcpRequest('tools/call',{name:tool.name,arguments:call.args},sessionHeaders,10)
        if(response.result?.isError)continue
        applyTriiQuotes(parseStructuredPayload(response.result),call.positions,new Date().toISOString())
      } catch { continue }
    }
  }
  const byKey=new Map(valid.map(p=>[p.provider_asset_id,p]))
  return positions.map(p=>p?.price_source==='quote'?byKey.get(p.provider_asset_id)??null:null)
}

export async function searchTriiInstruments(tokens:TriiTokens, query:string, market:string) {
  try {
    const headers={Authorization:`Bearer ${tokens.access_token}`,Accept:'application/json, text/event-stream','Content-Type':'application/json'}
    const initialized=await mcpRequest('initialize',{protocolVersion:PROTOCOL_VERSIONS[0],capabilities:{},clientInfo:{name:'PlaENC',version:'1.0.0'}},headers,1)
    const version=initialized.result?.protocolVersion
    if(typeof version!=='string'||!PROTOCOL_VERSIONS.includes(version))return []
    const session={...headers,'MCP-Protocol-Version':version,...(initialized.sessionId?{'Mcp-Session-Id':initialized.sessionId}:{})}
    await mcpNotification('notifications/initialized',session)
    const listed=await mcpRequest('tools/list',{},session,2)
    const tools=listed.result?.tools
    if(!Array.isArray(tools))return []
    const tool=tools.find((t:McpTool)=>typeof t.name==='string'&&/(search|find|lookup).*(stock|instrument|asset|security)|(stock|instrument|asset|security).*(search|find|lookup)/i.test(t.name)&&t.annotations?.readOnlyHint!==false&&!t.annotations?.destructiveHint)
    if(!tool)return []
    const props=tool.inputSchema?.properties??{}
    const args:Record<string,unknown>={}
    let querySet=false
    for(const [key,rawField] of Object.entries(props)) {
      const field=rawField as McpSchemaField
      if(/query|search|prompt|question|symbol|ticker|name/i.test(key)){args[key]=query;querySet=true}
      else if(/market|country|exchange|region/i.test(key)) {
        const wanted=market==='CB'?/colombia|local|bvc|cb/i:market==='US'?/us|usa|united states|nasdaq|nyse/i:null
        if(wanted&&field.enum?.some(v=>wanted.test(String(v))))args[key]=field.enum.find(v=>wanted.test(String(v)))
        else if(market==='CB')args[key]='Colombia'
        else if(market==='US')args[key]='US'
      } else if(key==='limit'||key==='page_size')args[key]=20
      else if(field.default!==undefined)args[key]=field.default
      else if(field.const!==undefined)args[key]=field.const
      else if((tool.inputSchema?.required??[]).includes(key))return []
    }
    if(!querySet)return []
    const response=await mcpRequest('tools/call',{name:tool.name,arguments:args},session,3)
    if(response.result?.isError)return []
    const payload=parseStructuredPayload(response.result)
    const rows:Record<string,unknown>[]=[]
    const visit=(x:unknown,d=0)=>{if(d>5||!x||typeof x!=='object')return;if(Array.isArray(x)){x.forEach(v=>visit(v,d+1));return}const r=x as Record<string,unknown>;if(firstString(r,['symbol','ticker','stock','instrument_symbol'])&&firstString(r,['name','asset_name','company','description']))rows.push(r);else Object.values(r).forEach(v=>visit(v,d+1))}
    visit(payload)
    return rows.slice(0,20).flatMap(r=>{
      const ticker=firstString(r,['symbol','ticker','stock','instrument_symbol'])?.toUpperCase()
      const name=firstString(r,['name','asset_name','company','description'])
      const currency=firstString(r,['currency','currency_code','currencyCode'])?.toUpperCase()??''
      const venue=firstString(r,['exchange','market','venue','mic'])??''
      const kind=firstString(r,['type','asset_type','instrument_type','security_type'])??''
      if(!ticker||!name)return []
      const region=/colombia|bvc|bogota|local|\bcb\b/i.test(venue)?'CB':/nasdaq|nyse|usa|united states|\bus\b/i.test(venue)?'US':currency==='COP'?'CB':currency==='USD'?'US':''
      if(market!=='auto'&&market!=='world'&&market!==region)return []
      return [{name,ticker,figi:ticker,exchange:region||'TRII',currency,type:/etf/i.test(kind)?'etf':/fund|fic/i.test(kind)?'fund':'stock',securityType:kind,participation:'',description:name,triiCompatible:true,quoteVerified:false}]
    })
  } catch {return []}
}

export async function fetchTriiPortfolio(tokens: TriiTokens, scopes: string[], watch: string[] = []) {
  const {readable,granted,tools,sessionHeaders} = await discoverReads(tokens,scopes)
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
    if (tool.kind !== 'portfolio' && tool.kind !== 'balance' && tool.kind !== 'cash') continue
    if (!granted.has('portfolio:read')) continue
    try {
      const result = await mcpRequest('tools/call', { name: tool.name, arguments: tool.args }, sessionHeaders, callId++)
      if (result.result?.isError) throw new Error('trii_provider_unavailable')
      const raw = parseStructuredPayload(result.result)
      const payload = Array.isArray(raw) && raw.length === 1 ? raw[0] : raw
      const rows = tool.kind === 'cash'
        ? extractCashBalances(payload)
        : extractHoldings(payload, tool.kind === 'balance')
      if (!rows) {
        console.warn('Trii holdings format', safeToolName(tool.name))
        // Cash is supplemental to positions and fund balances. A provider
        // schema change in this optional feed must not discard valid holdings.
        if (tool.kind !== 'cash') incomplete = true
        continue
      }
      positions.push(...rows)
      if (tool.kind !== 'cash') portfolioRead = true
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('trii_')) throw error
      throw new Error('trii_portfolio_format_unavailable')
    }
  }
  if (!portfolioRead || incomplete) throw new Error('trii_portfolio_format_unavailable')

  const diagnostics: TriiSyncDiagnostics = {
    version: 1,
    generated_at: new Date().toISOString(),
    positions: positions.length,
    quotable: positions.filter(isQuotable).length,
    quoted: 0,
    marketTools: 0,
    tools: [],
    // Read-only tools the classifier did not recognize. Their names are the
    // fallback evidence when no quote tool is detected at all.
    catalog: Array.from(new Set(Array.from(tools.values())
      .filter(tool => !readKind(tool.name, tool.description)
        && tool.annotations?.readOnlyHint !== false
        && !tool.annotations?.destructiveHint)
      .map(tool => safeToolName(tool.name))
      .filter(name => name !== '?')))
      .slice(0, 12),
  }

  // A value derived from a per-share price is only a fallback. Detach it while
  // quotes run so a fresher quote can replace it, then restore it if no quote
  // arrives. Broker-reported totals are never detached.
  const derivedValues = new Map<NormalizedPosition, number>()
  for (const position of positions) {
    if (!isQuotable(position) || position.current_value === null) continue
    if (!(position as NormalizedPosition & { [DERIVED_VALUE]?: true })[DERIVED_VALUE]) continue
    derivedValues.set(position, position.current_value)
    position.current_value = null
  }

  const manualQuotes: NormalizedPosition[] = []
  if (granted.has('market:read')) {
    // Funds are not stock quotes. Sending a fund name to a stock quote tool can
    // invalidate the whole response and overwrite a broker-reported balance.
    const marketTools = readable.filter(tool => tool.kind === 'market')
    const quotable = positions.filter(isQuotable)
    diagnostics.marketTools = marketTools.length
    const deadline = Date.now() + 20_000
    for (const tool of marketTools) {
      const diagnostic = marketDiagnostic(tool)
      diagnostics.tools.push(diagnostic)
      const eligible = quotable.filter(position => !tool.marketRegion
        || (tool.marketRegion === 'us') === position.provider_asset_id.includes(':us:'))
      if (!eligible.length) { diagnostic.skipped = 'no_positions_for_market'; continue }
      if (!tool.marketPlans) { diagnostic.skipped = 'unsupported_required_arguments'; continue }
      const calls = buildMarketCalls(tool, eligible)
      if (!calls.length) { diagnostic.skipped = 'no_call_variants'; continue }
      for (const call of calls) {
        if (Date.now() > deadline) { diagnostic.skipped = 'time_budget'; break }
        if (eligible.every(position => position.quoted_at != null)) break
        diagnostic.calls++
        try {
          const result = await mcpRequest('tools/call', { name: tool.name, arguments: call.args }, sessionHeaders, callId++)
          if (result.result?.isError) {
            diagnostic.errors++
            continue
          }
          const stats = applyTriiQuotes(parseStructuredPayload(result.result), eligible, new Date().toISOString())
          diagnostic.rows += stats.rows
          diagnostic.priced += stats.priced
          diagnostic.applied += stats.applied
          diagnostic.rejected += stats.rejected
          if (stats.rejected) diagnostic.rejections = mergeCounts(diagnostic.rejections, stats.reasons)
          if (!diagnostic.keys?.length && stats.keys.length) diagnostic.keys = stats.keys
        } catch {
          // A quote failure must not discard a valid holdings snapshot.
          diagnostic.errors++
        }
      }
      console.info('Trii quotes', JSON.stringify({ tool: safeToolName(tool.name), applied: diagnostic.applied, rows: diagnostic.rows }))
    }
    // Manual requests are quote-only and must never become broker holdings.
    for (const key of Array.from(new Set(watch)).slice(0, 8)) {
      if (Date.now() > deadline) break
      const quote = await requestPrice(key,marketTools,sessionHeaders,callId++)
      if (quote) manualQuotes.push(quote)
    }
    diagnostics.tools = diagnostics.tools.slice(0, 4)
    diagnostics.quoted = quotable.filter(position => position.current_value !== null).length
  }

  for (const [position, value] of Array.from(derivedValues.entries())) {
    if (position.current_value === null) position.current_value = value
  }
  diagnostics.quoted = positions.filter(isQuotable).filter(position => position.current_value !== null).length

  if (granted.has('movements:read')) {
    for (const tool of readable) {
      if (tool.kind !== 'movements') continue
      const imported = await readMovementPages(tool, sessionHeaders, () => callId++)
      movements.push(...imported)
    }
  }

  return { positions, manualQuotes, movements, capturedAt: new Date().toISOString(), diagnostics }
}

type McpSchemaField = {
  default?: unknown
  type?: string
  required?: string[]
  const?: unknown
  enum?: unknown[]
  items?: { type?: string }
}

type McpTool = {
  name: string
  description?: string
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean }
  inputSchema?: { required?: string[]; properties?: Record<string, McpSchemaField> }
  required?: string[]
}

type ReadKind = 'portfolio' | 'balance' | 'cash' | 'movements' | 'market'
type DeferredArg = { key: string; kind: 'text' | 'symbols'; type?: string }
type MarketArgPlan =
  | { kind: 'text'; key: string }
  | { kind: 'symbols'; key: string; multiple: boolean; container: 'string' | 'array' }
  | { kind: 'market'; key: string; values?: string[] }
  | { kind: 'currency'; key: string }
type ReadableTool = {
  name: string
  kind: ReadKind
  args: Record<string, unknown>
  deferred: DeferredArg[]
  marketPlans?: MarketArgPlan[] | null
  requiredKeys: string[]
  propertyKeys: string[]
  marketRegion?: 'local' | 'us' | null
}

function requiredToolArguments(tool: McpTool) {
  return Array.from(new Set([...(tool.required ?? []), ...(tool.inputSchema?.required ?? [])]))
}

function readKind(name: string, description?: string): ReadKind | null {
  if (name === 'get_stock_positions') return 'portfolio'
  if (name === 'get_fund_balances') return 'balance'
  if (name === 'get_cash_balances') return 'cash'
  if (name === 'list_movements') return 'movements'
  // Analysis, research and news tools can mention prices but are not quote
  // sources; calling them wastes attempts and, in production, returned errors.
  if (/(order|trade|buy|sell|create|cancel|simulate|history|status|session|analysis|research|news|sentiment|recommendation|forecast)/i.test(name)) return null
  // Instrument search returns candidates, not a current price. A name that also
  // says quote/price stays eligible, but a plain stock search does not.
  if (/(^|[_-])search([_-]|$)/i.test(name) && !/(quote|price|cotizacion|precio)/i.test(name)) return null
  if (/(quote|price|market_data|marketdata|stock_price|stock_quote|market_snapshot|cotizacion|cotizaciones|precio|precios)/i.test(name)) return 'market'
  // Some catalogues use a generic name such as `lookup_instruments` and only
  // explain in the description that the tool returns current prices.
  if (description && /(stock|market|instrument|price|quote|cotizacion|precio)/i.test(name)
    && /(cotizaci[oó]n|cotizaciones|precio actual|precios actuales|quote|quotation|last price|market price)/i.test(description)) return 'market'
  return null
}

function marketToolRegion(name: string): 'local' | 'us' | null {
  if (/^(get_us_stock_quote|get_us_stock_quotes|get_us_stock_price|get_us_stock_prices)$/i.test(name)) return 'us'
  if (/^get_stock_quote$/i.test(name)) return 'local'
  if (/(^|[_-])(us|usa|united_states|american|global)([_-]|$)/i.test(name)) return 'us'
  if (/(^|[_-])(local|colombia|colombian|bvc)([_-]|$)/i.test(name)) return 'local'
  return null
}

function isTextPromptKey(key: string) {
  return /^(context|query|prompt|question|instruction)$/i.test(key)
}

function isMovementCursorKey(key: string) {
  return /^(cursor|page_token|pageToken|continuation_token|continuationToken)$/i.test(key)
}

async function readMovementPages(tool: ReadableTool, headers: Record<string, string>, nextCallId: () => number) {
  const movements: NormalizedMovement[] = []
  const cursorKey = tool.propertyKeys.find(isMovementCursorKey)
  const args = { ...tool.args }
  const seenCursors = new Set<string>()
  const maxPages = 5

  for (let page = 0; page < maxPages; page++) {
    try {
      const result = await mcpRequest('tools/call', { name: tool.name, arguments: args }, headers, nextCallId())
      if (result.result?.isError) return []
      const raw = parseStructuredPayload(result.result)
      const payload = Array.isArray(raw) && raw.length === 1 ? raw[0] : raw
      collectRows(payload, [], movements)

      const pagination = movementPageInfo(payload)
      if (!pagination.hasMore) {
        const unique = new Map<string, NormalizedMovement>()
        for (const movement of movements) if (!unique.has(movement.external_movement_id)) unique.set(movement.external_movement_id, movement)
        return Array.from(unique.values())
      }

      if (!cursorKey || !pagination.nextCursor || seenCursors.has(pagination.nextCursor)) {
        console.warn('Trii movements pagination incomplete', { tool: safeToolName(tool.name), page: page + 1 })
        return []
      }
      seenCursors.add(pagination.nextCursor)
      args[cursorKey] = pagination.nextCursor
    } catch {
      // Activity is supplemental; do not lose a valid holdings snapshot.
      return []
    }
  }

  console.warn('Trii movements pagination limit reached', { tool: safeToolName(tool.name), pages: maxPages })
  return []
}

function movementPageInfo(value: unknown, depth = 0): { hasMore: boolean; nextCursor: string | null } {
  if (depth > 5 || !value || typeof value !== 'object') return { hasMore: false, nextCursor: null }
  if (Array.isArray(value)) {
    for (const item of value) {
      const pagination = movementPageInfo(item, depth + 1)
      if (pagination.hasMore || pagination.nextCursor) return pagination
    }
    return { hasMore: false, nextCursor: null }
  }

  const row = value as Record<string, unknown>
  const nextCursor = firstString(row, ['nextCursor', 'next_cursor', 'nextPageToken', 'next_page_token', 'continuationToken', 'continuation_token'])
  const hasMore = row.hasMore === true || row.has_more === true || row.more === true || nextCursor !== null
  if (hasMore || nextCursor) return { hasMore, nextCursor }

  for (const key of ['pagination', 'pageInfo', 'page_info', 'meta', 'data', 'result', 'results']) {
    if (!(key in row)) continue
    const pagination = movementPageInfo(row[key], depth + 1)
    if (pagination.hasMore || pagination.nextCursor) return pagination
  }
  return { hasMore: false, nextCursor: null }
}

function isSymbolKey(key: string) {
  return /^(symbol|symbols|ticker|tickers|stock|stocks|stock_symbol|stock_symbols|instrument|instruments|security|securities)$/i.test(key)
}

function isMarketKey(key: string) {
  return /^(market|markets|country|countries|exchange|exchanges|venue|board|region|market_id|marketId|exchange_code|mic)$/i.test(key)
}

function isCurrencyKey(key: string) {
  return /^(currency|currencies|currency_code|currencyCode|moneda|quote_currency|quoteCurrency)$/i.test(key)
}

function isIntervalKey(key: string) {
  return /^(interval|period|timeframe|time_frame|granularity|frequency|range)$/i.test(key)
}

function isLimitKey(key: string) {
  return /^(limit|page_size|pageSize|size|count|max|max_results|top)$/i.test(key)
}

function isDateKey(key: string) {
  return /^(date|day|as_of|asOf|from|to|start|end|start_date|end_date)$/i.test(key)
}

function literalFromField(field: McpSchemaField | undefined) {
  const value = field?.const ?? field?.default ?? (field?.enum?.length === 1 ? field.enum[0] : undefined)
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? value : undefined
}

function pickInterval(field: McpSchemaField | undefined) {
  const literal = literalFromField(field)
  if (literal !== undefined) return literal
  const values = field?.enum?.filter((value): value is string => typeof value === 'string') ?? []
  return values.find(value => /^(1d|d|day|daily|1day|diario)$/i.test(value)) ?? values[0] ?? '1d'
}

function planMarketArguments(tool: McpTool, requiredKeys: string[]) {
  const properties = tool.inputSchema?.properties ?? {}
  const plans: MarketArgPlan[] = []
  const literalArgs: Record<string, unknown> = {}
  for (const key of requiredKeys) {
    if (!/^[a-z][a-z0-9_]{0,48}$/i.test(key) || /token|password|secret|cursor|account|user/i.test(key)) return null
    const field = properties[key]
    if (isTextPromptKey(key)) {
      if (field?.type && field.type !== 'string') {
        if (field.type === 'object' && !field.required?.length) {
          literalArgs[key] = {}
          continue
        }
        return null
      }
      plans.push({ kind: 'text', key })
      continue
    }
    if (isSymbolKey(key)) {
      if (field?.type === 'object') return null
      plans.push({
        kind: 'symbols', key,
        multiple: field?.type === 'array' || (/s$/i.test(key) && !/^stock$/i.test(key)),
        container: field?.type === 'array' ? 'array' : 'string',
      })
      continue
    }
    if (isMarketKey(key)) {
      const literal = literalFromField(field)
      if (literal !== undefined) {
        literalArgs[key] = literal
        continue
      }
      const values = field?.enum?.filter((value): value is string => typeof value === 'string')
      plans.push({ kind: 'market', key, values: values?.length ? values : undefined })
      continue
    }
    if (isCurrencyKey(key)) {
      plans.push({ kind: 'currency', key })
      continue
    }
    if (isIntervalKey(key)) {
      literalArgs[key] = pickInterval(field)
      continue
    }
    if (isLimitKey(key)) {
      literalArgs[key] = literalFromField(field) ?? 25
      continue
    }
    if (isDateKey(key)) {
      literalArgs[key] = literalFromField(field) ?? new Date().toISOString().slice(0, 10)
      continue
    }
    const literal = literalFromField(field)
    if (literal !== undefined) {
      literalArgs[key] = literal
      continue
    }
    if (field?.type === 'number' || field?.type === 'integer') {
      literalArgs[key] = 1
      continue
    }
    if (field?.type === 'boolean') {
      literalArgs[key] = true
      continue
    }
    return null
  }
  return { plans, literalArgs }
}

function isQuotable(position: NormalizedPosition) {
  return !position.provider_asset_id.startsWith('trii:fund:')
    && (position.asset_type === 'stock' || position.asset_type === 'etf')
}

function markDerivedValue(position: NormalizedPosition) {
  Object.defineProperty(position, DERIVED_VALUE, { value: true, enumerable: false, configurable: true })
}

function safeToolName(name: string) {
  return /^[a-z][a-z0-9_.-]{0,64}$/i.test(name) ? name : '?'
}

function marketDiagnostic(tool: ReadableTool): TriiQuoteDiagnostic {
  return {
    tool: safeToolName(tool.name),
    required: tool.requiredKeys.slice(0, 8).map(safeToolName),
    properties: tool.propertyKeys.slice(0, 10).map(safeToolName),
    calls: 0,
    errors: 0,
    rows: 0,
    priced: 0,
    applied: 0,
    rejected: 0,
  }
}

function mergeCounts(current: Record<string, number> | undefined, next: Record<string, number>) {
  const merged = { ...(current ?? {}) }
  for (const [reason, count] of Object.entries(next)) merged[reason] = (merged[reason] ?? 0) + count
  return merged
}

function discoveryContext(kind: ReadKind) {
  if (kind === 'portfolio') return 'Consulta mis posiciones actuales de acciones. Para cada acción incluye mercado (local o Estados Unidos), nombre, ticker o símbolo bursátil exacto, cantidad de acciones, moneda, precio de mercado actual por acción, valor total actual de la posición y fecha u hora de cotización. Usa exclusivamente información disponible en Trii. Si el precio o el valor no está disponible, déjalo indicado como no disponible. No inventes ni estimes precios.'
  if (kind === 'balance') return 'Consulta mis fondos actuales con saldo, moneda y fecha de valoración disponibles en Trii. No inventes datos.'
  if (kind === 'cash') return 'Consulta únicamente mis saldos de efectivo disponibles en Trii, separados por moneda. Devuelve saldo disponible, moneda y tipo de saldo si están disponibles. No incluyas fondos de inversión, no inventes datos y no operes.'
  if (kind === 'market') return 'Consulta en Trii las cotizaciones actuales de las acciones de mi portafolio. Devuelve para cada una símbolo exacto, mercado local o Estados Unidos, moneda, último precio negociado y fecha/hora de cotización. Solicito solo lectura. No inventes valores.'
  return 'Consulta mis movimientos e inversiones en Trii para actualizar mi portafolio.'
}

function marketValueFor(plan: Extract<MarketArgPlan, { kind: 'market' }>, position: NormalizedPosition) {
  const isUs = position.provider_asset_id.includes(':us:')
  if (plan.values?.length) {
    const match = plan.values.find(value => marketMatchesPosition(position, value.toLowerCase()))
    return match ?? plan.values[0]
  }
  const key = plan.key.toLowerCase()
  if (key.includes('country')) return isUs ? 'US' : 'CO'
  if (key.includes('exchange') || key.includes('venue') || key.includes('board') || key === 'mic') return isUs ? 'NASDAQ' : 'BVC'
  return isUs ? 'us' : 'local'
}

function groupMarketPositions(
  positions: NormalizedPosition[],
  marketPlans: Array<Extract<MarketArgPlan, { kind: 'market' }>>,
  currencyPlans: Array<Extract<MarketArgPlan, { kind: 'currency' }>>,
) {
  const groups = new Map<string, { positions: NormalizedPosition[]; sample: NormalizedPosition }>()
  for (const position of positions) {
    const key = JSON.stringify([
      ...marketPlans.map(plan => marketValueFor(plan, position)),
      ...currencyPlans.map(() => position.currency_code),
    ])
    const group = groups.get(key) ?? { positions: [], sample: position }
    group.positions.push(position)
    groups.set(key, group)
  }
  return Array.from(groups.values())
}

function resolveMarketArgs(plans: MarketArgPlan[], position: NormalizedPosition) {
  const args: Record<string, unknown> = {}
  for (const plan of plans) {
    if (plan.kind === 'market') args[plan.key] = marketValueFor(plan, position)
    else if (plan.kind === 'currency') args[plan.key] = position.currency_code
  }
  return args
}

function quoteContext(positions: NormalizedPosition[]) {
  const list = positions.slice(0, 12).map(position => {
    const symbol = position.ticker ?? position.asset_name
    const market = position.provider_asset_id.includes(':us:') ? 'EE. UU.' : 'mercado local'
    return `${symbol} (${market}, ${position.currency_code})`
  }).join('; ')
  const remainder = positions.length > 12 ? ` y ${positions.length - 12} más` : ''
  return `Consulta la cotización actual de estas acciones: ${list}${remainder}. Devuelve símbolo, mercado, moneda, último precio por acción y fecha/hora de cotización. Es una consulta de solo lectura; no inventes ni estimes precios.`
}

function buildMarketCalls(tool: ReadableTool, positions: NormalizedPosition[]) {
  const plans = tool.marketPlans ?? []
  const symbolPlans = plans.filter((plan): plan is Extract<MarketArgPlan, { kind: 'symbols' }> => plan.kind === 'symbols')
  const marketPlans = plans.filter((plan): plan is Extract<MarketArgPlan, { kind: 'market' }> => plan.kind === 'market')
  const currencyPlans = plans.filter((plan): plan is Extract<MarketArgPlan, { kind: 'currency' }> => plan.kind === 'currency')
  const textPlans = plans.filter((plan): plan is Extract<MarketArgPlan, { kind: 'text' }> => plan.kind === 'text')
  const calls: Array<{ args: Record<string, unknown>; positions: NormalizedPosition[] }> = []
  const base = (sample: NormalizedPosition, group: NormalizedPosition[]) => {
    const args: Record<string, unknown> = { ...tool.args, ...resolveMarketArgs(plans, sample) }
    for (const plan of textPlans) args[plan.key] = quoteContext(group)
    return args
  }

  if (!symbolPlans.length) {
    for (const group of groupMarketPositions(positions, marketPlans, currencyPlans).slice(0, 6)) {
      calls.push({ positions: group.positions, args: base(group.sample, group.positions) })
    }
    return calls
  }

  if (symbolPlans.some(plan => !plan.multiple)) {
    // A single-symbol tool needs one call per position; the quote is still only
    // applied when the response names exactly one compatible holding.
    for (const position of positions.slice(0, 10)) {
      const args = base(position, [position])
      for (const plan of symbolPlans) args[plan.key] = position.ticker ?? position.asset_name
      calls.push({ positions: [position], args })
    }
    return calls
  }

  for (const group of groupMarketPositions(positions, marketPlans, currencyPlans).slice(0, 6)) {
    const args = base(group.sample, group.positions)
    for (const plan of symbolPlans) {
      const symbols = Array.from(new Set(group.positions.flatMap(position => [position.ticker, position.asset_name]).filter((value): value is string => Boolean(value))))
      args[plan.key] = plan.container === 'array' ? symbols : symbols.join(',')
    }
    calls.push({ positions: group.positions, args })
  }
  return calls
}

const CONTAINER_HINT_KEYS = new Set([
  'data', 'result', 'results', 'quote', 'quotes', 'price', 'prices', 'market', 'markets',
  'local', 'us', 'items', 'stocks', 'assets', 'instruments', 'marketdata', 'market_data',
  'payload', 'response', 'body', 'content', 'summary', 'meta', 'metadata', 'currency',
  'currencies', 'exchange', 'country', 'updatedat', 'updated_at', 'timestamp', 'asof',
  'as_of', 'date', 'datetime',
])

function firstQuotePrice(row: Record<string, unknown>) {
  const direct = firstNumber(row, [
    'lastPrice', 'last_price', 'marketPrice', 'market_price', 'currentPrice', 'current_price',
    'unitPrice', 'unit_price', 'pricePerShare', 'price_per_share', 'pricePerUnit', 'price_per_unit',
    'lastTradedPrice', 'last_traded_price', 'closePrice', 'close_price', 'closingPrice',
    'closing_price', 'price', 'last', 'close',
  ])
  if (direct !== null) return direct
  const nested = row.price ?? row.last ?? row.close ?? row.quote
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
    return firstNumber(nested as Record<string, unknown>, ['amount', 'price', 'last', 'close'])
  }
  return null
}

function isSymbolHint(value: string) {
  const trimmed = value.trim()
  if (!/^[A-Za-z0-9][A-Za-z0-9.:_-]{0,23}$/.test(trimmed)) return false
  return !CONTAINER_HINT_KEYS.has(trimmed.toLowerCase())
}

function applyTriiQuotes(payload: unknown, positions: NormalizedPosition[], fetchedAt: string) {
  const stats = {
    applied: 0,
    rows: 0,
    priced: 0,
    rejected: 0,
    reasons: {} as Record<string, number>,
    keys: [] as string[],
  }
  const reject = (reason: string) => {
    stats.rejected++
    stats.reasons[reason] = (stats.reasons[reason] ?? 0) + 1
  }
  const visit = (value: unknown, depth: number, hint: string | null) => {
    if (depth > 8 || value === null || typeof value !== 'object') return
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1, null)
      return
    }
    const row = value as Record<string, unknown>
    const price = firstQuotePrice(row)
    const symbol = firstString(row, [
      'ticker', 'symbol', 'stock', 'asset', 'instrument', 'name', 'symbolCode', 'symbol_code',
      'stockSymbol', 'stock_symbol', 'security', 'securityCode', 'security_code',
      'displaySymbol', 'display_symbol',
    ]) ?? (hint && isSymbolHint(hint) ? hint : null)

    if (price !== null || symbol) {
      if (!stats.keys.length) {
        stats.keys = Object.keys(row).filter(key => /^[a-z][a-z0-9_]{0,30}$/i.test(key)).slice(0, 10)
      }
      if (price !== null) {
        stats.rows++
        if (price > 0) stats.priced++
      }
      if (symbol && price !== null && price > 0) {
        const currency = firstString(row, [
          'currency', 'currency_code', 'currencyCode', 'moneda', 'quoteCurrency',
          'quote_currency', 'settlementCurrency', 'settlement_currency',
        ])?.toUpperCase()
        const market = firstString(row, [
          'market', 'exchange', 'country', 'marketId', 'market_id', 'countryCode', 'country_code',
          'venue', 'board', 'mic', 'exchangeCode', 'exchange_code',
        ])?.toLowerCase()
        const observedAt = firstTimestamp(row, [
          'timestamp', 'asOf', 'as_of', 'quotedAt', 'quoted_at', 'updatedAt', 'updated_at',
          'lastUpdated', 'last_updated', 'lastTradeDate', 'last_trade_date', 'tradeDate',
          'trade_date', 'date', 'dateTime', 'datetime',
        ])
        if (!isFreshQuote(observedAt)) {
          reject('stale')
        } else {
          const keys = symbolKeys(symbol)
          const candidates = positions.filter(position => {
            const names = [position.ticker, position.asset_name]
              .filter(Boolean)
              .flatMap(value => Array.from(symbolKeys(value!)))
            return names.some(name => keys.has(name))
          })
          if (candidates.length !== 1) reject(candidates.length ? 'ambiguous' : 'no_match')
          // A watch key already fixes the market and its currency, and Trii's
          // quote payload often omits the currency. Only a contradicting
          // currency invalidates the match; the symbol must still be exact.
          else if (candidates[0].provider_asset_id.startsWith('trii:watch:')
            && (symbol.toUpperCase() !== candidates[0].ticker
              || (currency !== undefined && candidates[0].currency_code !== currency))) reject('no_match')
          else if (!candidates[0].provider_asset_id.startsWith('trii:watch:') && currency && candidates[0].currency_code !== currency) reject('currency')
          else if (market && !marketMatchesPosition(candidates[0], market)) reject('market')
          else {
            // A compatible quote is the best available current market value.
            // If the quote phase fails, the broker-reported total remains the
            // fallback already present on the position.
            candidates[0].current_value = price * candidates[0].quantity
            candidates[0].price_source = 'quote'
            candidates[0].unit_price = price
            candidates[0].quote_delayed = typeof row.delayed === 'boolean' ? row.delayed : null
            candidates[0].market_open = typeof row.market_open === 'boolean' ? row.market_open : null
            // Trii's observed quote payload has no source timestamp. Keep this as
            // the fetch time; do not represent it as the exchange observation time.
            candidates[0].quoted_at = fetchedAt
            stats.applied++
          }
        }
      } else if (price !== null) {
        reject('no_symbol')
      }
    }

    // Quote payloads arrive as arrays, named containers or maps keyed by symbol.
    // Walking every child (with the key as a symbol hint) covers all three while
    // still requiring a positive per-share price before applying anything.
    for (const [key, child] of Object.entries(row)) {
      if (child && typeof child === 'object') visit(child, depth + 1, key)
    }
  }
  visit(payload, 0, null)
  return stats
}

function symbolKeys(value: string) {
  const keys = new Set<string>()
  const add = (candidate: string) => {
    const normalized = candidate.toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (normalized) keys.add(normalized)
  }
  const base = value.trim()
  add(base)
  const withoutExchange = base.replace(/^(.+?)[.:\-/]([A-Za-z]{1,4})$/, '$1')
  if (withoutExchange !== base) add(withoutExchange)
  const withoutLegalSuffix = base.replace(/\s+(S\.?A\.?S?|INC\.?|CORP\.?|LTDA\.?|PLC\.?)$/i, '')
  if (withoutLegalSuffix !== base) add(withoutLegalSuffix)
  return keys
}

function marketMatchesPosition(position: NormalizedPosition, market: string) {
  const isUs = position.provider_asset_id.includes(':us:')
  const normalized=market.toLowerCase().replace(/[^a-z0-9]/g,'')
  if (/(us|usa|unitedstates|nyse|nasdaq|amex|arca|otc|bats|xnas|xase|arcx|xnys|otcm)/.test(normalized)) return isUs
  if (/(local|colombia|colombian|bvc|bogota|bolsadevaloresdecolombia|xbog|^cb$)/.test(normalized)) return !isUs
  return !position.provider_asset_id.startsWith('trii:watch:')
}

function firstTimestamp(row: Record<string, unknown>, keys: string[]): string | number | null {
  for (const key of keys) {
    const value = row[key]
    if (typeof value === 'string' && value.trim()) {
      const trimmed = value.trim()
      if (/^\d{10,13}$/.test(trimmed)) return Number(trimmed)
      return trimmed
    }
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
  // Tolerate a small clock skew while rejecting stale or clearly future quotes.
  return age >= -5 * 60_000 && age <= 7 * 86_400_000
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
        if (!entry || typeof entry !== 'object') return null
        const record = entry as Record<string, unknown>
        const stock = (typeof record.stock === 'string' ? record.stock : firstString(record, ['symbol', 'ticker', 'stock_symbol', 'asset', 'instrument']))?.trim()
        const quantity = firstNumber(record, ['quantity', 'shares', 'units'])
        const currency = (typeof record.currency === 'string' ? record.currency : firstString(record, ['currency_code', 'currencyCode', 'moneda']))?.toUpperCase()
        if (!stock || stock.length > 140 || quantity === null || !Number.isFinite(quantity) || quantity < 0
          || !currency || !/^[A-Za-z]{3,8}$/.test(currency)) return null
        const reportedValue = firstNumber(record, ['market_value', 'current_value', 'marketValue', 'total_market_value', 'position_value', 'valor_mercado'])
        const unitPrice = firstNumber(record, ['unit_price', 'unitPrice', 'price_per_share', 'pricePerShare', 'market_price', 'marketPrice', 'last_price', 'lastPrice', 'current_price', 'currentPrice', 'precio_actual', 'price', 'precio'])
        const derivedValue = reportedValue === null && unitPrice !== null && unitPrice > 0 ? unitPrice * quantity : null
        const position: NormalizedPosition = {
          provider_asset_id: ['trii', market, stock, currency].join(':'),
          asset_name: stock, ticker: stock.length <= 24 ? stock : null, asset_type: 'stock',
          quantity, currency_code: currency, cost_basis: null,
          // Prefer a broker-reported position total. Only derive it from an explicit
          // per-share price and the reported quantity; never guess a missing price.
          current_value: reportedValue ?? derivedValue,
          unit_price: unitPrice,
          price_source: reportedValue !== null ? 'broker' : derivedValue !== null ? 'derived' : null,
        }
        if (reportedValue === null && derivedValue !== null) markDerivedValue(position)
        positions.push(position)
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
  const reportedStockValue = firstNumber(row, ['current_value','currentValue','total_market_value','position_value','market_value','total_value','totalValue','marketValue'])
  const position = normalizePosition({
    ...row,
    asset_name: row.asset_name ?? row.stock_name ?? row.fund_name ?? row.company_name ?? row.fundName ?? row.nombre,
    currency: row.currency ?? row.moneda,
    quantity: units ?? (fund && amount !== null ? 1 : undefined),
    current_value: reportedStockValue ?? (fund ? amount : derivedStockValue),
    asset_type: row.asset_type ?? row.assetType ?? (fund ? 'fund' : 'stock'),
    id: row.id ?? row.stock_id ?? row.fund_id,
  })
  if (!position || position.quantity <= 0) return null
  if (fund) position.price_source = 'broker'
  else if (reportedStockValue !== null) position.price_source = 'broker'
  else if (derivedStockValue !== undefined) {
    position.unit_price = unitPrice
    position.price_source = 'derived'
    markDerivedValue(position)
  }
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

function extractCashBalances(payload: unknown, depth = 0): NormalizedPosition[] | null {
  if (depth > 6 || payload === null || typeof payload !== 'object') return null
  if (Array.isArray(payload)) {
    const rows: NormalizedPosition[] = []
    for (const item of payload) {
      const part = extractCashBalances(item, depth + 1)
      if (!part) return null
      rows.push(...part)
    }
    return Array.from(rows.reduce((totals, position) => {
      const existing = totals.get(position.currency_code)
      if (existing) existing.current_value = (existing.current_value ?? 0) + (position.current_value ?? 0)
      else totals.set(position.currency_code, { ...position })
      return totals
    }, new Map<string, NormalizedPosition>()).values())
  }
  const row = payload as Record<string, unknown>
  if (row.error || row.has_more || row.hasMore || row.next_cursor || row.nextCursor) return null
  for (const key of ['cash_balances', 'cashBalances', 'balances', 'accounts', 'items', 'data', 'result', 'results']) {
    if (key in row && typeof row[key] === 'object') return extractCashBalances(row[key], depth + 1)
  }
  const currency = firstString(row, ['currency', 'currency_code', 'currencyCode', 'moneda'])?.toUpperCase()
  const amount = firstNumber(row, [
    'cash_balance', 'cashBalance', 'available_balance', 'availableBalance', 'available_cash',
    'availableCash', 'balance', 'amount', 'value', 'saldo',
  ])
  if (!currency || !/^[A-Z]{3,8}$/.test(currency) || amount === null) return null
  return [{
    provider_asset_id: `trii:cash:${currency}`,
    asset_name: `Efectivo disponible (${currency})`,
    asset_type: 'cash', ticker: null, quantity: 1, cost_basis: null,
    current_value: amount, currency_code: currency, unit_price: null,
    price_source: 'broker', quote_delayed: null, market_open: null, quoted_at: null,
  }]
}

type McpResponse = { result?: { tools?: unknown; [key: string]: unknown }; error?: unknown; sessionId: string | null }

async function mcpRequest(method: string, params: Record<string, unknown>, headers: Record<string, string>, id: number) {
  let response: Response | null = null
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      response = await fetch(MCP_URL, { method: 'POST', headers, cache: 'no-store', signal: AbortSignal.timeout(10_000), body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) })
    } catch {
      if (attempt === 0) {
        await new Promise(resolve => setTimeout(resolve, 250))
        continue
      }
      console.warn('Trii MCP request failed', { phase: method, reason: 'network_or_timeout' })
      throw new Error('trii_provider_unavailable')
    }
    if (![429, 502, 503, 504].includes(response.status) || attempt === 1) break
    const retryAfter = Number(response.headers.get('retry-after'))
    const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(1_500, retryAfter * 1_000) : 300
    await new Promise(resolve => setTimeout(resolve, delay))
  }
  if (!response) throw new Error('trii_provider_unavailable')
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
  if (record.structuredContent) {
    const structured = parseStructuredPayload(record.structuredContent)
    // Some servers send an empty structured object and put the JSON in content.
    if (structured !== null && (!(typeof structured === 'object') || Array.isArray(structured) || Object.keys(structured as Record<string, unknown>).length > 0)) return structured
  }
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
