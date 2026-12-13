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
function installMcpMock(options: { stale?: boolean } = {}) {
  const calls: RpcCall[] = []
  const quoteTimestamp = new Date(Date.now() - (options.stale ? 30 : 1) * 86_400_000).toISOString()
  const tools = [
    {
      name: 'get_stock_quotes',
      annotations: { readOnlyHint: true },
      inputSchema: { required: ['context', 'symbols'], properties: { context: { type: 'string' }, symbols: { type: 'array' } } },
    },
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
    {
      name: 'list_movements',
      annotations: { readOnlyHint: true },
      inputSchema: { required: ['context'], properties: { context: { type: 'string' } } },
    },
  ]
  const toolResults: Record<string, unknown> = {
    get_stock_positions: {
      content: [{
        type: 'text',
        text: JSON.stringify({
          local: [{ stock: 'ECOPETROL', quantity: 10, currency: 'COP', price: 1950 }],
          us: [{ stock: 'AAPL', quantity: 2, currency: 'USD', market_value: 400 }],
        }),
      }],
    },
    get_fund_balances: {
      content: [{ type: 'text', text: JSON.stringify({ fund_balances: [{ asset_name: 'Fondo Vista', currency: 'COP', current_value: 500000 }] }) }],
    },
    get_stock_quotes: {
      content: [{
        type: 'text',
        text: JSON.stringify({
          quotes: [
            { ticker: 'ECOPETROL', market: 'bvc', currency: 'COP', last_price: 2000, as_of: quoteTimestamp },
            { ticker: 'AAPL', market: 'NASDAQ', currency: 'USD', last_price: 250, as_of: quoteTimestamp },
          ],
        }),
      }],
    },
    list_movements: { content: [{ type: 'text', text: JSON.stringify({ movements: [] }) }] },
  }

  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as RpcCall
    calls.push(body)
    if (body.id === undefined) return new Response(null, { status: 202 })
    let result: unknown = {}
    if (body.method === 'initialize') result = { protocolVersion: '2025-11-25', capabilities: {}, serverInfo: { name: 'trii', version: 'test' } }
    else if (body.method === 'tools/list') result = { tools }
    else if (body.method === 'tools/call') result = toolResults[body.params?.name ?? ''] ?? { content: [] }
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
  assert.equal(apple?.current_value, 500)
  assert.equal(fund?.current_value, 500000)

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
})
