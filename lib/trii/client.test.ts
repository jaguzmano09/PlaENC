import { strict as assert } from 'node:assert'
import * as nodeModule from 'node:module'
import { afterEach, test } from 'node:test'

// Next.js resolves the `server-only` marker; the native Node test runner does not.
// Register a resolve hook before importing the client so its server guard is inert.
const { registerHooks } = nodeModule as unknown as {
  registerHooks: (hooks: {
    resolve: (specifier: string, context: unknown, nextResolve: (specifier: string, context: unknown) => unknown) => unknown
  }) => void
}

const clientPromise = (async () => {
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === 'server-only') return { url: 'data:text/javascript,export{}', shortCircuit: true }
      return nextResolve(specifier, context)
    },
  })
  return import('./client.ts')
})()

const realFetch = globalThis.fetch

type RpcCall = {
  id?: number
  method?: string
  params?: { name?: string; arguments?: Record<string, unknown> }
}

const tokens = { access_token: 'synthetic-access-token', refresh_token: null, expires_at: null }
const scopes = ['balance:read', 'portfolio:read', 'movements:read', 'market:read']

// The quote tool is deliberately listed before the holdings tool: discovery must
// not read position state, and the quote phase must run after positions resolve.
function installMcpMock(options: {
  stale?: boolean
  quoteTool?: Record<string, unknown>
  quoteResult?: unknown | ((args: Record<string, unknown>) => unknown)
  quoteResults?: Record<string, unknown | ((args: Record<string, unknown>) => unknown)>
  cashBalances?: unknown
  positions?: unknown
  movementTool?: Record<string, unknown>
  movementResult?: unknown | ((args: Record<string, unknown>) => unknown)
  extraTools?: Record<string, unknown>[]
  transientQuoteFailures?: number
} = {}) {
  const calls: RpcCall[] = []
  let transientQuoteFailures = options.transientQuoteFailures ?? 0
  const quoteTimestamp = new Date(Date.now() - (options.stale ? 30 : 1) * 86_400_000).toISOString()
  const quoteTool = options.quoteTool ?? {
    name: 'get_stock_quotes',
    annotations: { readOnlyHint: true },
    inputSchema: { required: ['context', 'symbols'], properties: { context: { type: 'string' }, symbols: { type: 'array' } } },
  }
  const quoteToolName = String(quoteTool.name ?? 'get_stock_quotes')
  const tools = [
    quoteTool,
    {
      name: 'get_stock_positions',
      annotations: { readOnlyHint: true },
      inputSchema: { required: ['context'], properties: { context: { type: 'string' } } },
    },
    {
      name: 'get_fund_balances',
      annotations: { readOnlyHint: true },
      inputSchema: { required: ['context'], properties: { context: { type: 'string' } } },
    },
    options.movementTool ?? {
      name: 'list_movements',
      annotations: { readOnlyHint: true },
      inputSchema: { required: ['context'], properties: { context: { type: 'string' } } },
    },
    ...(options.extraTools ?? []),
  ]
  const defaultPositions = {
    local: [{ stock: 'ECOPETROL', quantity: 10, currency: 'COP', price: 1950 }],
    us: [{ stock: 'AAPL', quantity: 2, currency: 'USD', market_value: 400 }],
  }
  const defaultQuoteResult = {
    content: [{
      type: 'text',
      text: JSON.stringify({
        quotes: [
          { ticker: 'ECOPETROL', market: 'bvc', currency: 'COP', last_price: 2000, as_of: quoteTimestamp },
          { ticker: 'AAPL', market: 'NASDAQ', currency: 'USD', last_price: 250, as_of: quoteTimestamp },
        ],
      }),
    }],
  }
  const toolResults: Record<string, unknown> = {
    get_stock_positions: {
      content: [{ type: 'text', text: JSON.stringify(options.positions ?? defaultPositions) }],
    },
    get_fund_balances: {
      content: [{ type: 'text', text: JSON.stringify({ fund_balances: [{ asset_name: 'Fondo Vista', currency: 'COP', current_value: 500000 }] }) }],
    },
    [quoteToolName]: options.quoteResult ?? defaultQuoteResult,
    list_movements: options.movementResult ?? { content: [{ type: 'text', text: JSON.stringify({ movements: [] }) }] },
  }
  Object.assign(toolResults, options.quoteResults ?? {})
  if (options.cashBalances !== undefined) {
    toolResults.get_cash_balances = {
      content: [{ type: 'text', text: JSON.stringify(options.cashBalances) }],
    }
  }

  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as RpcCall
    calls.push(body)
    if (body.id === undefined) return new Response(null, { status: 202 })
    if (body.method === 'tools/call' && body.params?.name === quoteToolName && transientQuoteFailures > 0) {
      transientQuoteFailures--
      return new Response('temporarily unavailable', { status: 503, headers: { 'Retry-After': '0' } })
    }
    let result: unknown = {}
    if (body.method === 'initialize') result = { protocolVersion: '2025-11-25', capabilities: {}, serverInfo: { name: 'trii', version: 'test' } }
    else if (body.method === 'tools/list') result = { tools }
    else if (body.method === 'tools/call') {
      const entry = toolResults[body.params?.name ?? ''] ?? { content: [] }
      result = typeof entry === 'function'
        ? (entry as (args: Record<string, unknown>) => unknown)(body.params?.arguments ?? {})
        : entry
    }
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: body.id, result }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'mcp-session-id': 'synthetic-session' },
    })
  }) as typeof fetch

  return calls
}

afterEach(() => {
  globalThis.fetch = realFetch
})

test('applies stock quotes and keeps fund balances when the quote tool precedes positions', async () => {
  const calls = installMcpMock()
  const { fetchTriiPortfolio } = await clientPromise
  const snapshot = await fetchTriiPortfolio(tokens, scopes)

  const eco = snapshot.positions.find(position => position.asset_name === 'ECOPETROL')
  const apple = snapshot.positions.find(position => position.asset_name === 'AAPL')
  const fund = snapshot.positions.find(position => position.asset_name === 'Fondo Vista')
  assert.equal(eco?.current_value, 20000)
  // A compatible market quote refreshes the valuation used by the chart.
  assert.equal(apple?.current_value, 500)
  assert.equal(fund?.current_value, 500000)
  assert.equal(snapshot.diagnostics.quotable, 2)
  assert.equal(snapshot.diagnostics.quoted, 2)
  assert.equal(snapshot.diagnostics.marketTools, 1)
  assert.equal(snapshot.diagnostics.tools[0]?.rows, 2)
  assert.equal(snapshot.diagnostics.tools[0]?.applied, 2)
  assert.equal(apple?.price_source, 'quote')
  assert.equal(apple?.unit_price, 250)
  assert.ok(apple?.quoted_at)

  const toolCalls = calls.filter(call => call.method === 'tools/call').map(call => call.params?.name)
  assert.deepEqual(toolCalls, ['get_stock_positions', 'get_fund_balances', 'get_stock_quotes', 'list_movements'])
  const quoteCall = calls.find(call => call.method === 'tools/call' && call.params?.name === 'get_stock_quotes')
  assert.deepEqual(quoteCall?.params?.arguments?.symbols, ['ECOPETROL', 'AAPL'])
  assert.equal(typeof quoteCall?.params?.arguments?.context, 'string')
})

test('ignores stale stock quotes and keeps the broker-reported value', async () => {
  installMcpMock({ stale: true })
  const { fetchTriiPortfolio } = await clientPromise
  const snapshot = await fetchTriiPortfolio(tokens, scopes)

  const eco = snapshot.positions.find(position => position.asset_name === 'ECOPETROL')
  const apple = snapshot.positions.find(position => position.asset_name === 'AAPL')
  assert.equal(eco?.current_value, 19500)
  assert.equal(apple?.current_value, 400)
  assert.equal(snapshot.diagnostics.tools[0]?.applied, 0)
  assert.equal(snapshot.diagnostics.tools[0]?.rejections?.stale, 2)
})

test('calls a single-symbol quote tool once per position with a market enum', async () => {
  const calls = installMcpMock({
    quoteTool: {
      name: 'get_stock_prices',
      annotations: { readOnlyHint: true },
      inputSchema: {
        required: ['symbol', 'market'],
        properties: { symbol: { type: 'string' }, market: { type: 'string', enum: ['local', 'us'] } },
      },
    },
    positions: {
      local: [{ stock: 'ECOPETROL', quantity: 10, currency: 'COP' }],
      us: [{ stock: 'AAPL', quantity: 2, currency: 'USD' }],
    },
    quoteResult: (args: Record<string, unknown>) => ({
      content: [{
        type: 'text',
        text: JSON.stringify({
          quote: {
            symbol: args.symbol,
            market: args.market,
            currency: args.symbol === 'AAPL' ? 'USD' : 'COP',
            price: args.symbol === 'AAPL' ? 250 : 2000,
            timestamp: new Date().toISOString(),
          },
        }),
      }],
    }),
  })
  const { fetchTriiPortfolio } = await clientPromise
  const snapshot = await fetchTriiPortfolio(tokens, scopes)

  assert.equal(snapshot.positions.find(position => position.asset_name === 'ECOPETROL')?.current_value, 20000)
  assert.equal(snapshot.positions.find(position => position.asset_name === 'AAPL')?.current_value, 500)
  const quoteCalls = calls.filter(call => call.method === 'tools/call' && call.params?.name === 'get_stock_prices')
  assert.equal(quoteCalls.length, 2)
  assert.deepEqual(quoteCalls.map(call => call.params?.arguments), [
    { symbol: 'ECOPETROL', market: 'local' },
    { symbol: 'AAPL', market: 'us' },
  ])
})

test('reads quotes from maps keyed by symbol', async () => {
  const fresh = new Date().toISOString()
  installMcpMock({
    positions: {
      local: [
        { stock: 'ECOPETROL', quantity: 10, currency: 'COP' },
        { stock: 'NUCO', quantity: 3, currency: 'COP' },
      ],
      us: [{ stock: 'AAPL', quantity: 2, currency: 'USD', market_value: 400 }],
    },
    quoteResult: {
      content: [{
        type: 'text',
        text: JSON.stringify({
          data: {
            local: {
              ECOPETROL: { last_price: 2000, currency: 'COP', as_of: fresh },
              NUCO: { last_price: 100, currency: 'COP', as_of: fresh },
            },
            us: { AAPL: { last_price: 250, currency: 'USD', as_of: fresh } },
          },
        }),
      }],
    },
  })
  const { fetchTriiPortfolio } = await clientPromise
  const snapshot = await fetchTriiPortfolio(tokens, scopes)

  assert.equal(snapshot.positions.find(position => position.asset_name === 'ECOPETROL')?.current_value, 20000)
  assert.equal(snapshot.positions.find(position => position.asset_name === 'NUCO')?.current_value, 300)
  assert.equal(snapshot.positions.find(position => position.asset_name === 'AAPL')?.current_value, 500)
  assert.equal(snapshot.diagnostics.tools[0]?.applied, 3)
  assert.equal(snapshot.positions.find(position => position.asset_name === 'AAPL')?.unit_price, 250)
})

test('keeps the snapshot and reports an unsupported quote schema', async () => {
  const calls = installMcpMock({
    quoteTool: {
      name: 'get_stock_quotes',
      annotations: { readOnlyHint: true },
      inputSchema: {
        required: ['filters'],
        properties: { filters: { type: 'object', required: ['symbols'] } },
      },
    },
  })
  const { fetchTriiPortfolio } = await clientPromise
  const snapshot = await fetchTriiPortfolio(tokens, scopes)

  assert.equal(snapshot.positions.find(position => position.asset_name === 'ECOPETROL')?.current_value, 19500)
  assert.equal(snapshot.diagnostics.quoted, 2)
  assert.equal(snapshot.diagnostics.tools[0]?.skipped, 'unsupported_required_arguments')
  assert.equal(calls.filter(call => call.method === 'tools/call' && call.params?.name === 'get_stock_quotes').length, 0)
})

test('recognizes a quote tool by its description when the name is generic', async () => {
  const fresh = new Date().toISOString()
  installMcpMock({
    quoteTool: {
      name: 'lookup_instruments',
      description: 'Returns the last price and quotation date for each instrument.',
      annotations: { readOnlyHint: true },
      inputSchema: {
        required: ['symbols'],
        properties: { symbols: { type: 'array' } },
      },
    },
    quoteResult: {
      content: [{
        type: 'text',
        text: JSON.stringify({
          quotes: [
            { symbol: 'ECOPETROL', currency: 'COP', price: 2000, timestamp: fresh },
          ],
        }),
      }],
    },
  })
  const { fetchTriiPortfolio } = await clientPromise
  const snapshot = await fetchTriiPortfolio(tokens, scopes)

  assert.equal(snapshot.positions.find(position => position.asset_name === 'ECOPETROL')?.current_value, 20000)
  assert.equal(snapshot.diagnostics.marketTools, 1)
  assert.equal(snapshot.diagnostics.tools[0]?.tool, 'lookup_instruments')
})

test('applies the observed local stock quote contract', async () => {
  const calls = installMcpMock({
    quoteTool: {
      name: 'get_stock_quote',
      annotations: { readOnlyHint: true },
      inputSchema: {
        required: ['stock', 'context'],
        properties: { stock: { type: 'string' }, context: { type: 'string' } },
      },
    },
    positions: {
      local: [
        { stock: 'ECOPETROL', quantity: 40, currency: 'COP' },
        { stock: 'NUCO', quantity: 2, currency: 'COP' },
      ],
      us: [],
    },
    quoteResult: (args: Record<string, unknown>) => ({
      content: [{
        type: 'text',
        text: JSON.stringify({
          stock: args.stock,
          currency: 'COP',
          price: args.stock === 'ECOPETROL' ? 2240 : 44140,
          delayed: false,
          market_open: true,
          best_bid: 2235,
          best_ask: 2245,
          price_step: 5,
          limit_price_bands: { lower: 2000, upper: 2500 },
          auction: null,
        }),
      }],
    }),
  })
  const { fetchTriiPortfolio } = await clientPromise
  const snapshot = await fetchTriiPortfolio(tokens, scopes)

  assert.equal(snapshot.positions.find(position => position.asset_name === 'ECOPETROL')?.current_value, 89600)
  assert.equal(snapshot.positions.find(position => position.asset_name === 'NUCO')?.current_value, 88280)
  assert.equal(snapshot.diagnostics.tools[0]?.rows, 2)
  assert.equal(snapshot.diagnostics.tools[0]?.applied, 2)
  assert.equal(snapshot.diagnostics.tools[0]?.rejections, undefined)
  assert.ok(Number.isFinite(Date.parse(snapshot.diagnostics.generated_at)))
  const quoteCalls = calls.filter(call => call.method === 'tools/call' && call.params?.name === 'get_stock_quote')
  assert.equal(quoteCalls.length, 2)
  assert.ok(quoteCalls.every(call => typeof call.params?.arguments?.stock === 'string' && typeof call.params?.arguments?.context === 'string'))
})

test('routes local and US holdings only to their matching Trii quote tools', async () => {
  const calls = installMcpMock({
    quoteTool: {
      name: 'get_stock_quote', annotations: { readOnlyHint: true },
      inputSchema: { required: ['stock', 'context'], properties: { stock: { type: 'string' }, context: { type: 'string' } } },
    },
    extraTools: [{
      name: 'get_us_stock_quote', annotations: { readOnlyHint: true },
      inputSchema: { required: ['symbol', 'context'], properties: { symbol: { type: 'string' }, context: { type: 'string' } } },
    }],
    positions: {
      local: [{ stock: 'ECOPETROL', quantity: 2, currency: 'COP' }],
      us: [{ stock: 'AAPL', quantity: 3, currency: 'USD' }],
    },
    quoteResults: {
      get_stock_quote: (args: Record<string, unknown>) => ({ content: [{ type: 'text', text: JSON.stringify({ stock: args.stock, currency: 'COP', price: 2200, market_open: true, delayed: false }) }] }),
      get_us_stock_quote: (args: Record<string, unknown>) => ({ content: [{ type: 'text', text: JSON.stringify({ symbol: args.symbol, currency: 'USD', price: 100, market_open: true, delayed: true }) }] }),
    },
  })
  const { fetchTriiPortfolio } = await clientPromise
  const snapshot = await fetchTriiPortfolio(tokens, scopes)
  const callsFor = (tool: string) => calls.filter(call => call.method === 'tools/call' && call.params?.name === tool)
  assert.deepEqual(callsFor('get_stock_quote').map(call => call.params?.arguments?.stock), ['ECOPETROL'])
  assert.deepEqual(callsFor('get_us_stock_quote').map(call => call.params?.arguments?.symbol), ['AAPL'])
  assert.equal(snapshot.positions.find(position => position.asset_name === 'ECOPETROL')?.current_value, 4400)
  const apple = snapshot.positions.find(position => position.asset_name === 'AAPL')
  assert.equal(apple?.current_value, 300)
  assert.equal(apple?.quote_delayed, true)
  assert.equal(apple?.market_open, true)
  assert.equal(apple?.price_source, 'quote')
  assert.equal(apple?.unit_price, 100)
})

test('retries one transient Trii quote outage and keeps the complete holdings response', async () => {
  const calls = installMcpMock({ transientQuoteFailures: 1 })
  const { fetchTriiPortfolio } = await clientPromise
  const snapshot = await fetchTriiPortfolio(tokens, scopes)
  const quoteCalls = calls.filter(call => call.method === 'tools/call' && call.params?.name === 'get_stock_quotes')
  assert.equal(quoteCalls.length, 2)
  assert.equal(snapshot.positions.find(position => position.asset_name === 'ECOPETROL')?.current_value, 20000)
  assert.equal(snapshot.diagnostics.tools[0]?.applied, 2)
})

test('imports cash balances by currency and aggregates repeated rows without valuing them as shares', async () => {
  const calls = installMcpMock({
    extraTools: [{
      name: 'get_cash_balances', annotations: { readOnlyHint: true },
      inputSchema: { required: ['context'], properties: { context: { type: 'string' } } },
    }],
    cashBalances: { cash_balances: [
      { currency: 'COP', available_balance: 15000 },
      { currency: 'COP', available_balance: 5000 },
      { currency: 'USD', balance: 25 },
    ] },
  })
  const { fetchTriiPortfolio } = await clientPromise
  const snapshot = await fetchTriiPortfolio(tokens, scopes)
  const cash = snapshot.positions.filter(position => position.asset_type === 'cash')
  assert.equal(calls.filter(call => call.method === 'tools/call' && call.params?.name === 'get_cash_balances').length, 1)
  assert.deepEqual(cash.map(position => [position.currency_code, position.current_value]), [['COP', 20000], ['USD', 25]])
  assert.ok(cash.every(position => position.quantity === 1 && position.unit_price === null && position.price_source === 'broker'))
})

test('keeps the portfolio when Trii returns an unsupported optional cash format', async () => {
  installMcpMock({
    extraTools: [{
      name: 'get_cash_balances', annotations: { readOnlyHint: true },
      inputSchema: { required: ['context'], properties: { context: { type: 'string' } } },
    }],
    cashBalances: { cash_balances: { unrecognized: true } },
  })
  const { fetchTriiPortfolio } = await clientPromise
  const snapshot = await fetchTriiPortfolio(tokens, scopes)

  assert.ok(snapshot.positions.some(position => position.asset_name === 'ECOPETROL'))
  assert.ok(snapshot.positions.some(position => position.asset_name === 'Fondo Vista'))
  assert.equal(snapshot.positions.some(position => position.asset_type === 'cash'), false)
})

test('paginates Trii movements with bounded cursors and deduplicates repeated ids', async () => {
  const calls = installMcpMock({
    movementTool: {
      name: 'list_movements', annotations: { readOnlyHint: true },
      inputSchema: { required: ['context'], properties: { context: { type: 'string' }, cursor: { type: 'string' } } },
    },
    movementResult: (args: Record<string, unknown>) => ({
      content: [{ type: 'text', text: JSON.stringify(args.cursor
        ? { movements: [
          { id: 'm2', type: 'buy', ticker: 'NUCO', currency: 'COP', date: '2026-12-12T10:00:00Z', quantity: 2 },
          { id: 'm3', type: 'sell', ticker: 'ECOPETROL', currency: 'COP', date: '2026-12-12T11:00:00Z', quantity: 1 },
        ], has_more: false }
        : { movements: [
          { id: 'm1', type: 'buy', ticker: 'NUCO', currency: 'COP', date: '2026-12-11T10:00:00Z', quantity: 1 },
          { id: 'm2', type: 'buy', ticker: 'NUCO', currency: 'COP', date: '2026-12-12T10:00:00Z', quantity: 2 },
        ], has_more: true, next_cursor: 'opaque-page-token' }) }],
    }),
  })
  const { fetchTriiPortfolio } = await clientPromise
  const snapshot = await fetchTriiPortfolio(tokens, scopes)

  const callsForMovements = calls.filter(call => call.method === 'tools/call' && call.params?.name === 'list_movements')
  assert.equal(callsForMovements.length, 2)
  assert.equal(callsForMovements[0]?.params?.arguments?.cursor, undefined)
  assert.equal(callsForMovements[1]?.params?.arguments?.cursor, 'opaque-page-token')
  assert.deepEqual(snapshot.movements.map(movement => movement.external_movement_id), ['m1', 'm2', 'm3'])
})

test('does not treat analysis tools as quote sources', async () => {
  installMcpMock({
    quoteTool: {
      name: 'get_stock_analysis',
      description: 'Returns an analysis that may mention a reference price.',
      annotations: { readOnlyHint: true },
      inputSchema: {
        required: ['stock', 'context'],
        properties: { stock: { type: 'string' }, context: { type: 'string' } },
      },
    },
  })
  const { fetchTriiPortfolio } = await clientPromise
  const snapshot = await fetchTriiPortfolio(tokens, scopes)

  assert.equal(snapshot.diagnostics.marketTools, 0)
  assert.deepEqual(snapshot.diagnostics.catalog, ['get_stock_analysis'])
  assert.equal(snapshot.positions.find(position => position.asset_name === 'ECOPETROL')?.current_value, 19500)
})

test('does not treat instrument search as a quote source', async () => {
  installMcpMock({
    quoteTool: {
      name: 'search_stocks',
      description: 'Search stocks by name and return matches that may include a reference price.',
      annotations: { readOnlyHint: true },
      inputSchema: {
        required: ['context'],
        properties: { context: { type: 'string' } },
      },
    },
  })
  const { fetchTriiPortfolio } = await clientPromise
  const snapshot = await fetchTriiPortfolio(tokens, scopes)

  assert.equal(snapshot.diagnostics.marketTools, 0)
  assert.deepEqual(snapshot.diagnostics.catalog, ['search_stocks'])
  assert.equal(snapshot.positions.find(position => position.asset_name === 'ECOPETROL')?.current_value, 19500)
})

test('prices an external US symbol separately from broker holdings', async () => {
  const calls = installMcpMock({
    quoteTool: {
      name: 'get_stock_quote', annotations: { readOnlyHint: true },
      inputSchema: { required: ['stock', 'context'], properties: { stock: { type: 'string' }, context: { type: 'string' } } },
    },
    extraTools: [{
      name: 'get_us_stock_quote', annotations: { readOnlyHint: true },
      inputSchema: { required: ['symbol', 'context'], properties: { symbol: { type: 'string' }, context: { type: 'string' } } },
    }],
    positions: {
      local: [{ stock: 'ECOPETROL', quantity: 2, currency: 'COP' }],
      us: [{ stock: 'AAPL', quantity: 3, currency: 'USD' }],
    },
    quoteResults: {
      get_stock_quote: (args: Record<string, unknown>) => ({ content: [{ type: 'text', text: JSON.stringify({ stock: args.stock, currency: 'COP', price: 2200, market_open: true, delayed: false }) }] }),
      get_us_stock_quote: (args: Record<string, unknown>) => ({ content: [{ type: 'text', text: JSON.stringify({ symbol: args.symbol, currency: 'USD', price: 100, market_open: true, delayed: true }) }] }),
    },
  })
  const { fetchTriiPortfolio } = await clientPromise
  const snapshot = await fetchTriiPortfolio(tokens, scopes, ['trii:watch:us:MSFT', 'trii:watch:us:MSFT', 'trii:watch:us:BAD INPUT'])
  assert.equal(snapshot.positions.some(row => row.ticker === 'MSFT'), false)
  assert.equal(snapshot.manualQuotes.length, 1)
  assert.equal(snapshot.manualQuotes[0].ticker, 'MSFT')
  assert.equal(snapshot.manualQuotes[0].unit_price, 100)
  assert.equal(calls.filter(call => call.params?.arguments?.symbol === 'MSFT').length, 1)
})

test('preview reads only the selected market and rejects incompatible listings', async () => {
  const { previewTriiQuote } = await clientPromise
  for (const mismatch of [null, {market:'BVC'}, {market:'LSE'}, {currency:'COP'}, {symbol:'TSM2'}]) {
    const calls = installMcpMock({
      quoteTool: {
        name:'get_us_stock_quote', annotations:{readOnlyHint:true},
        inputSchema:{required:['symbol','context'],properties:{symbol:{type:'string'},context:{type:'string'}}},
      },
      quoteResult:{content:[{type:'text',text:JSON.stringify({symbol:'TSM',currency:'USD',market:'NYSE',price:101,...mismatch})}]},
    })
    assert.equal(await previewTriiQuote(tokens, [], 'trii:watch:us:TSM'), null)
    assert.equal(calls.length,0)
    const result = await previewTriiQuote(tokens, scopes, 'trii:watch:us:TSM')
    assert.equal(result?.unit_price, mismatch ? undefined : 101)
    assert.deepEqual(calls.filter(c=>c.method==='tools/call').map(c=>c.params?.name),['get_us_stock_quote'])
  }
})

test('searches Trii instruments with the requested market and returns identity fields', async () => {
  const calls=installMcpMock({extraTools:[{
    name:'search_stocks',annotations:{readOnlyHint:true},
    inputSchema:{required:['query','market'],properties:{query:{type:'string'},market:{type:'string',enum:['US','Colombia']}}},
  }],quoteResults:{search_stocks:{content:[{type:'text',text:JSON.stringify({results:[
    {name:'Ecopetrol SA',symbol:'EC',exchange:'NYSE',currency:'USD',type:'ADR'},
    {name:'Ecopetrol SA',symbol:'ECOPETROL',exchange:'BVC',currency:'COP',type:'Common Stock'},
  ]})}]}}})
  const {searchTriiInstruments}=await clientPromise
  const candidates=await searchTriiInstruments(tokens,'Ecopetrol','CB')
  assert.deepEqual(candidates.map(x=>[x.ticker,x.exchange,x.currency,x.type]),[['ECOPETROL','CB','COP','stock']])
  const call=calls.find(x=>x.method==='tools/call')
  assert.equal(call?.params?.arguments?.query,'Ecopetrol')
  assert.equal(call?.params?.arguments?.market,'Colombia')
  assert.equal(calls.some(x=>x.params?.name==='get_stock_positions'),false)
})

test('previews ANT through the same generic bulk quote tool used by sync',async()=>{
 const calls=installMcpMock({quoteResult:{content:[{type:'text',text:JSON.stringify({quotes:[{symbol:'ANT',market:'NASDAQ',currency:'USD',last_price:10,as_of:new Date().toISOString()}]})}]}})
 const {previewTriiQuote}=await clientPromise
 const quote=await previewTriiQuote(tokens,scopes,'trii:watch:us:ANT')
 assert.equal(quote?.ticker,'ANT')
 assert.equal(quote?.unit_price,10)
 assert.equal(calls.find(c=>c.method==='tools/call')?.params?.name,'get_stock_quotes')
})

test('previews several candidates with one tool discovery and maps the ticker rather than FIGI',async()=>{
 const calls=installMcpMock({quoteResult:{content:[{type:'text',text:JSON.stringify({quotes:[
  {symbol:'ANT',market:'NASDAQ',currency:'USD',last_price:10,as_of:new Date().toISOString()},
  {symbol:'AAPL',market:'NASDAQ',currency:'USD',last_price:200,as_of:new Date().toISOString()},
 ]})}]}})
 const {previewTriiQuotes}=await clientPromise
 const quotes=await previewTriiQuotes(tokens,scopes,['trii:watch:us:ANT','trii:watch:us:AAPL'])
 assert.deepEqual(quotes.map(q=>q?.ticker),['ANT','AAPL'])
 const quoteCall=calls.find(c=>c.method==='tools/call')
 assert.deepEqual(quoteCall?.params?.arguments?.symbols,['ANT','AAPL'])
 assert.equal(calls.filter(c=>c.method==='tools/list').length,1)
})

test('accepts a watch-key quote when the payload omits the currency',async()=>{
 installMcpMock({quoteResult:{content:[{type:'text',text:JSON.stringify({quotes:[
  {symbol:'ECOPETROL',market:'bvc',last_price:1950,as_of:new Date().toISOString()},
 ]})}]}})
 const {previewTriiQuote}=await clientPromise
 const quote=await previewTriiQuote(tokens,scopes,'trii:watch:local:ECOPETROL')
 assert.equal(quote?.unit_price,1950)
 assert.equal(quote?.currency_code,'COP')
})

test('rejects a watch-key quote that states another currency',async()=>{
 installMcpMock({quoteResult:{content:[{type:'text',text:JSON.stringify({quotes:[
  {symbol:'ECOPETROL',market:'bvc',currency:'USD',last_price:1950,as_of:new Date().toISOString()},
 ]})}]}})
 const {previewTriiQuote}=await clientPromise
 assert.equal(await previewTriiQuote(tokens,scopes,'trii:watch:local:ECOPETROL'),null)
})
