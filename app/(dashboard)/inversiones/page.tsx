import { linkPrice } from '@/lib/actions/portfolio'
import { FundUnitCalculator } from '@/components/portfolio/FundUnitCalculator'
import { PortfolioPanels } from '@/components/portfolio/PortfolioPanels'
import { ManualOperationForm } from '@/components/portfolio/ManualOperationForm'
import { PortfolioPriceChangeNotice, type PortfolioPriceChange } from '@/components/portfolio/PortfolioPriceChangeNotice'
import { PortfolioHistory } from '@/components/portfolio/PortfolioHistory'
import { WorkspacePageHeader } from '@/components/ui/WorkspacePageHeader'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { formatMoney } from '@/lib/finance/currency'
import { deletePortfolioPosition, recordActivity } from '@/lib/actions/portfolio'
import { todayInBogota } from '@/lib/date-utils'
import { PortfolioAllocationChart, type AllocationPosition } from '@/components/portfolio/PortfolioAllocationChart'
import { getDailyCopReferenceRates } from '@/lib/finance/exchange-rates'
import { calculatePortfolioCopEstimate } from '@/lib/portfolio/reporting'
import { PortfolioPositionForm, type ImportedIdentity, type HeldIdentity } from '@/components/portfolio/PortfolioPositionForm'
import { PortfolioCsv } from '@/components/portfolio/PortfolioCsv'
import { manualComparison } from '@/lib/portfolio/manual-comparison'

const assetLabels: Record<string, string> = { stock: 'Acción', etf: 'ETF', fund: 'Fondo de inversión', crypto: 'Criptoactivo', fixed_income: 'Renta fija', real_estate: 'Inmueble', cash: 'Efectivo', other: 'Otro activo' }
type Position = { fund_units_estimated:boolean; price_checked_at:string|null; pricing_key:string|null; fund_units:number|null; updated_at:string; id: string; asset_name: string; asset_type: string; broker_name: string; ticker: string | null; quantity: number; cost_basis: number; current_value: number | null; currency_code: string; valued_at: string | null; change_pct: number | null; change_compared_at: string | null; contribution_date: string | null; notes: string | null }
type ImportedPosition = { id: string; snapshot_id: string; provider_asset_id: string; asset_name: string; asset_type: string; ticker: string | null; quantity: number; cost_basis: number | null; current_value: number | null; currency_code: string; unit_price: number | null; price_source: string | null; quote_delayed: boolean | null; market_open: boolean | null; quoted_at: string | null; change_pct: number | null; change_compared_at: string | null }

type Snapshot = { id: string; captured_at: string; provider: string; broker_name: string; connection_id: string | null }
type Movement = { id: string; movement_type: string; asset_name: string | null; ticker: string | null; quantity: number | null; amount: number | null; currency_code: string; occurred_at: string; provider: string; broker_name: string }

export default async function PortfolioPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; trii?: string; day?: string; tools?: string; journal?: string; view?: string }> }) {
  const filters = await searchParams
  const supabase = await createClient()
  const [{ data: { user } }, { data, error }, { data: movementsData }, snapshots] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from('portfolio_positions').select('*').order('broker_name').order('asset_name'),
    supabase.from('portfolio_provider_movements').select('id, movement_type, asset_name, ticker, quantity, amount, currency_code, occurred_at, provider, broker_name').order('occurred_at', { ascending: false }).limit(24),
    readAllSnapshots(supabase),
  ])
  if (error) throw new Error('Portfolio data could not be loaded')
  const positions = (data ?? []) as Position[]
  const availableDays = Array.from(new Set(snapshots.map((snapshot) => bogotaDate(snapshot.captured_at))))
  const selectedDay = filters.day && availableDays.includes(filters.day) ? filters.day : null
  const isCurrentSnapshot = !selectedDay
  const selectedSnapshots = latestSnapshotPerConnection(snapshots.filter((snapshot) => !selectedDay || bogotaDate(snapshot.captured_at) === selectedDay))
  const latestSnapshots = latestSnapshotPerConnection(snapshots)
  const selectedSnapshotIds = selectedSnapshots.map((snapshot) => snapshot.id)
  const importedQuery = selectedSnapshotIds.length
    ? supabase.from('portfolio_snapshot_positions').select('*').in('snapshot_id', selectedSnapshotIds).order('asset_name')
    : null
  const { data: importedData } = importedQuery ? await importedQuery : { data: [] }
  const importedPositions = ((importedData ?? []) as ImportedPosition[]).map(item =>
    item.provider_asset_id.startsWith('trii:fund:') ? { ...item, asset_type: 'fund' } : item)
  const movements = (movementsData ?? []) as Movement[]
  const service = createServiceRoleClient()
  const { data: connections, error: connectionsError } = user
    ? await service.from('portfolio_provider_connections').select('id, provider, broker_name, connected_at, granted_scopes, last_sync_at, last_success_at, last_error_code, consecutive_failures').eq('user_id', user.id)
    : { data: [], error: null }
  if (connectionsError) throw new Error('Portfolio connections could not be loaded')
  const triiConnection = (connections ?? []).find((item) => item.provider === 'trii' && item.broker_name === 'Trii')
  const marketAccess = Boolean(triiConnection?.granted_scopes.includes('market:read'))
  const triiConnected = Boolean(triiConnection)
  const needsTriiReauthorization = filters.trii === 'trii_reconnect_required' || triiConnection?.last_error_code === 'trii_reconnect_required'
  const triiLatestSnapshot = latestSnapshots.find((snapshot) => snapshot.provider === 'trii' && snapshot.broker_name === 'Trii')
  const snapshotById = new Map(selectedSnapshots.map((snapshot) => [snapshot.id, snapshot]))
  const imported = importedPositions.map(p=>({broker:snapshotById.get(p.snapshot_id)?.broker_name ?? '',name:p.asset_name,symbol:p.ticker,currency:p.currency_code}))
  // Held instruments complete units and cost when the member selects one again.
  // Manual rows come first because they carry the cost the member entered.
  const held: HeldIdentity[] = [
    ...positions.filter(p=>p.asset_type==='stock'||p.asset_type==='etf').map(p=>({
      name:p.asset_name, symbol:p.ticker, currency:p.currency_code, quantity:Number(p.quantity), costBasis:Number(p.cost_basis),
    })),
    ...importedPositions.filter(p=>p.asset_type==='stock'||p.asset_type==='etf').map(p=>({
      name:p.asset_name, symbol:p.ticker, currency:p.currency_code, quantity:Number(p.quantity), costBasis:null,
    })),
  ]
  const normalize = (name: string) => name.trim().toUpperCase()
  const overlaps = isCurrentSnapshot ? positions.filter(manual => importedPositions.some(row =>
    row.currency_code === manual.currency_code && row.asset_type === manual.asset_type
    && normalize(snapshotById.get(row.snapshot_id)?.broker_name ?? '') === normalize(manual.broker_name)
    && (manual.ticker && row.ticker ? normalize(manual.ticker) === normalize(row.ticker)
      : normalize(manual.asset_name) === normalize(row.asset_name))
  )) : []
  const priceChanges: PortfolioPriceChange[] = isCurrentSnapshot ? [
    ...importedPositions
      .filter((position) => (position.asset_type === 'stock' || position.asset_type === 'etf') && position.change_pct !== null)
      .map((position) => {
        const snapshot = snapshotById.get(position.snapshot_id)
        return { id: `provider:${position.id}`, assetName: position.asset_name, ticker: position.ticker, brokerName: snapshot?.broker_name ?? 'Broker', currencyCode: position.currency_code, changePct: Number(position.change_pct), comparedAt: position.change_compared_at, sourceLabel: position.price_source === 'quote' ? `Cotización de ${snapshot?.broker_name ?? 'broker'}` : `Valor informado por ${snapshot?.broker_name ?? 'broker'}` }
      }),
    ...positions
      .filter((position) => (position.asset_type === 'stock' || position.asset_type === 'etf') && position.change_pct !== null)
      .map((position) => ({ id: `manual:${position.id}`, assetName: position.asset_name, ticker: position.ticker, brokerName: position.broker_name, currencyCode: position.currency_code, changePct: Number(position.change_pct), comparedAt: position.change_compared_at, sourceLabel: 'Valoración registrada' })),
  ] : []
  const today = todayInBogota()
  const page = Number(filters.journal)
  const journalPage = Number.isSafeInteger(page) && page > 0 && page <= 1000000 ? page : 1
  const start = (journalPage - 1) * 50
  const [activity, summary] = await Promise.all([
    supabase.from('portfolio_manual_activity').select('*', {count:'exact'})
      .order('occurred_at', {ascending:false}).order('id').range(start, start + 49),
    supabase.rpc('portfolio_journal_totals', {}),
  ])
  const journalUrl = (number: number) => '/inversiones?journal=' + number + (selectedDay ? '&day=' + selectedDay : '') + '#manual-activity'
  const history = await Promise.all(latestSnapshots.map(async broker => {
    const days = new Map<string,string>()
    for (const cut of snapshots) {
      if (cut.connection_id !== broker.connection_id || cut.broker_name !== broker.broker_name || cut.provider !== broker.provider) continue
      const day = bogotaDate(cut.captured_at)
      if (!days.has(day)) days.set(day,cut.id)
      if (days.size === 30) break
    }
    if (days.size < 2) return null
    const { data: rows, error: historyError, count } = await supabase.from('portfolio_snapshot_positions')
      .select('snapshot_id,currency_code,current_value,provider_asset_id,asset_name,asset_type,unit_price,price_source,quoted_at',{count:'exact'}).in('snapshot_id',Array.from(days.values()))
    if (historyError || count !== rows.length) return <p key={broker.id}>Historial incompleto para {broker.broker_name}.</p>
    return Array.from(new Set(rows.map(row => row.currency_code)), currency => {
      const points = Array.from(days, ([day,id]) => {
        const items = rows.filter(row => row.snapshot_id === id && row.currency_code === currency)
        const value = !items.length || items.some(row => row.current_value === null) ? null : items.reduce((sum,row) => sum + Number(row.current_value),0)
        return { day, value }
      }).reverse()
      const quotes = rows.filter(row => row.currency_code === currency && row.price_source === 'quote'
        && (row.asset_type === 'stock' || row.asset_type === 'etf') && row.quoted_at && Number(row.unit_price) > 0)
      const instruments = Array.from(new Set(quotes.map(row => row.provider_asset_id)), id => {
        const observations = quotes.filter(row => row.provider_asset_id === id)
        const prices = new Map(observations.map(row => [row.snapshot_id, row.unit_price]))
        return {
          id,
          name: observations[0].asset_name + (id.startsWith('trii:us:') ? ' · EE. UU.' : id.startsWith('trii:local:') ? ' · Local' : ''),
          points: points.map(({day}) => ({day, value: prices.get(days.get(day)!) ?? null})),
        }
      }).sort((a,b) => a.name.localeCompare(b.name, 'es'))
      return <PortfolioHistory instruments={instruments} key={broker.id + currency} broker={broker.broker_name} currency={currency} points={points} />
    })
  }))

  const totals = new Map<string, { invested: number; investedKnown: boolean; current: number; unvaluedCount: number; count: number }>()
  const addTotal = (currency: string, invested: number | null, current: number | null) => {
    const total = totals.get(currency) ?? { invested: 0, investedKnown: true, current: 0, unvaluedCount: 0, count: 0 }
    if (invested === null) total.investedKnown = false
    else total.invested += invested
    if (current === null) total.unvaluedCount++
    else total.current += current
    total.count++
    totals.set(currency, total)
  }
  if (isCurrentSnapshot) {
    positions.forEach((item) => addTotal(item.currency_code, item.quantity * item.cost_basis, item.current_value))
    importedPositions.forEach((item) => addTotal(item.currency_code, item.cost_basis === null ? null : item.quantity * item.cost_basis, item.current_value))
  } else importedPositions.forEach((item) => addTotal(item.currency_code, item.cost_basis === null ? null : item.quantity * item.cost_basis, item.current_value))
  const comparable = new Map<string, { cost: number; value: number; count: number }>()
  for (const item of [...(isCurrentSnapshot ? positions : []), ...importedPositions]) {
    if (item.current_value === null || item.cost_basis === null || item.cost_basis <= 0 || item.quantity <= 0) continue
    const group = comparable.get(item.currency_code) ?? { cost: 0, value: 0, count: 0 }
    group.cost += item.quantity * item.cost_basis
    group.value += item.current_value
    group.count++
    comparable.set(item.currency_code, group)
  }
  const reportingDay = selectedDay ?? today
  const copRates = await getDailyCopReferenceRates(Array.from(totals.keys()), reportingDay)
  const copEstimate = calculatePortfolioCopEstimate(totals, copRates, reportingDay)
  const chartRates = Object.fromEntries([
    ['COP', { rateToCop: 1, rateDate: reportingDay }],
    ...copEstimate.usedRates.map((rate) => [rate.currency, { rateToCop: rate.rateToCop, rateDate: rate.rateDate }]),
  ]) as Record<string, { rateToCop: number; rateDate: string }>
  const allocationPositions: AllocationPosition[] = [
    ...(isCurrentSnapshot ? positions.map(item => ({ id: item.id, name: item.asset_name, assetType: item.asset_type, broker: item.broker_name, currency: item.currency_code, value: item.current_value, estimated: item.fund_units_estimated })) : []),
    ...importedPositions.map(item => ({ id: item.id, name: item.asset_name, assetType: item.asset_type, broker: snapshotById.get(item.snapshot_id)?.broker_name ?? 'Broker', currency: item.currency_code, value: item.current_value })),
  ]

  const lastRead = triiConnection?.last_success_at ?? triiLatestSnapshot?.captured_at
  const now = Date.now()
  const nextRead = [0, 1].flatMap(offset => {
    const date = new Date(now - 5 * 3600000 + offset * 86400000)
    const times = [0, 6].includes(date.getUTCDay()) ? ['10:00'] : ['09:30','12:30','15:30']
    return times.map(time => date.toISOString().slice(0,10) + 'T' + time + ':00-05:00')
  }).find(time => Date.parse(time) > now)
  const connectionPanel = <section aria-labelledby="trii-title" className={triiConnected ? 'border-y border-ledger-line py-3' : 'surface-card border-l-4 border-l-ledger-green p-5'}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 id="trii-title" className="font-serif text-xl">{!triiConnected ? 'Importa tu portafolio de Trii' : needsTriiReauthorization ? 'Trii · Renueva el permiso' : 'Trii · Conectada'}</h2>
        <p className="text-sm text-ledger-muted">{!triiConnected ? 'Consulta tus acciones, fondos y movimientos con acceso de solo lectura. PlaENC no puede enviar órdenes.' : lastRead ? 'Último corte · ' + formatDateTime(lastRead) : 'Actualiza para consultar tu primer corte.'}</p>
        {triiConnected && !needsTriiReauthorization && nextRead && <p className="text-xs text-ledger-muted">Próxima consulta programada · {formatDateTime(nextRead)} (Colombia)</p>}
        {triiConnected && !needsTriiReauthorization && Boolean(triiConnection?.consecutive_failures) && <p role="alert" className="text-sm text-amber-900">Falló la última consulta. {lastRead && 'Se conserva el corte anterior.'}</p>}
      </div>
      {!triiConnected || needsTriiReauthorization ? <a className="btn btn-primary" href="/api/portfolio/trii/connect">{triiConnected ? 'Volver a autorizar' : 'Conectar Trii'}</a> :
        <form action="/api/portfolio/trii/sync" method="post"><button className="btn btn-secondary">Actualizar Trii</button></form>}
    </div>
    <details className="mt-2 text-sm leading-6">
      <summary className="cursor-pointer font-medium text-ledger-green">Horarios y permisos{triiConnected && ' · Gestionar conexión'}</summary>
      <p>Consultas programadas de lunes a viernes a las 9:30, 12:30 y 15:30, y sábados y domingos a las 10:00, hora de Colombia. Los precios pueden tener retraso.</p>
      <p>Autorizas en Trii la lectura de posiciones, saldos, movimientos y cotizaciones. PlaENC cifra el permiso en el servidor. Al desconectar se eliminan los datos importados y se intenta revocar el acceso en Trii. <a href="/privacidad" className="underline">Privacidad</a></p>
      {triiConnected && <form action="/api/portfolio/trii/disconnect" method="post"><button className="btn btn-secondary mt-3">Desconectar y borrar datos</button></form>}
    </details>
  </section>

  return <div className="mx-auto max-w-5xl space-y-5 sm:space-y-6">
    <WorkspacePageHeader
      guide={["Revisa primero la distribución y el valor de tus posiciones.","Cada cifra conserva su moneda; el equivalente en COP es una referencia estimada.","Para indicar lo que tienes, elige Agregar inversión. Para anotar una compra o venta, usa Registrar operación. En Posiciones puedes vincular precios de Trii o de la SFC para inversiones manuales compatibles."]}
      title="Portafolio de inversiones"
      description="Una vista para entender cómo se reparte tu inversión y revisar cada posición."
      context="Valores informativos · separados de tus cuentas y presupuestos"
    />
    <PortfolioPanels actions key={'actions-' + (filters.error ?? filters.saved ?? filters.tools ?? 'closed')}
      initial={filters.error === 'csv' ? 'csv' : ['activity','linked_trade'].includes(filters.error ?? '') ? 'trade' : filters.tools === '1' || filters.error === 'invalid' ? 'position' : undefined}
      panels={[
        { id: 'position', title: 'Agregar inversión', hint: 'Un activo que ya tienes', content: <div id="add-position">
          <p className="mt-3 text-sm">Registra una posición actual. Si tu broker ya la importó, evita agregarla dos veces.</p>
          <PortfolioPositionForm imported={imported} held={held} triiConnected={triiConnected} marketAccess={marketAccess} />
        </div> },
        { id: 'csv', title: 'Importar CSV', hint: 'Varias posiciones desde un archivo', content: <PortfolioCsv /> },
        { id: 'trade', title: 'Registrar operación', hint: 'Compras, ventas o dividendos', content: <>
          <p className="mt-3 text-sm text-ledger-muted">Anota compras, ventas, dividendos, aportes y retiros para consultarlos en un solo lugar.</p>
        <ManualOperationForm positions={positions.map(({id, asset_name, broker_name, currency_code, ticker, asset_type, updated_at, cost_basis}) => ({id, asset_name, broker_name, currency_code, ticker, asset_type, updated_at, cost_basis}))} today={today} requestId={crypto.randomUUID()} />
        </> },
      ]} />
    {filters.error && <p role="alert" className="feedback feedback-error">{filters.error === 'linked_trade' ? 'No se guardó la operación ni cambió la posición. Verifica que sea de hoy, que queden unidades después de una venta y vuelve a cargar la página si la posición cambió.' : filters.error === 'quantity_value' ? 'No se guardó la posición: al cambiar las unidades, indica también su nuevo valor total o precio por unidad.' : filters.error === 'pricing' ? 'No pudimos vincular la fuente. Revisa el activo y vuelve a consultar el precio.' : filters.error === 'activity' ? 'No se guardó la operación. Revisa el monto, la fecha y la moneda.' : filters.error === 'csv' ? 'No se importó el archivo. Revisa fechas futuras y posiciones manuales repetidas.' : filters.error === 'invalid' ? 'Revisa los datos de la posición.' : 'No pudimos guardar ese cambio. Inténtalo de nuevo.'}</p>}
    {filters.saved && <p role="status" className="feedback feedback-success">{filters.saved === 'linked_trade' ? 'Operación y posición actualizadas. La valoración usa el último precio disponible.' : filters.saved === 'fund_kept' ? 'Vinculamos el fondo con la SFC. El corte publicado es anterior a tu saldo actual, así que conservamos tu valor y se actualizará cuando haya un corte más reciente.' : filters.saved === 'pricing' ? 'Fuente de valoración actualizada.' : filters.saved === 'activity' ? 'Operaciones actualizadas.' : filters.saved === 'csv' ? 'Otros activos importados.' : 'Posición guardada.'}</p>}
    {filters.trii && <p role={['connected', 'synced', 'disconnected', 'sync_throttled', 'sync_in_progress'].includes(filters.trii) ? 'status' : 'alert'} className={`feedback ${['connected', 'synced', 'disconnected', 'sync_throttled', 'sync_in_progress'].includes(filters.trii) ? 'feedback-success' : 'feedback-error'}`}>{triiMessage(filters.trii)}</p>}
    {filters.day && !selectedDay && <p role="status" className="feedback feedback-error">No hay un corte guardado para esa fecha; mostramos los datos más recientes disponibles.</p>}

    {(!triiConnected || needsTriiReauthorization) && connectionPanel}
    {selectedDay && <p role="status">Corte del {selectedDay} · Solo posiciones importadas. <a href="/inversiones" className="underline">Volver al portafolio actual</a></p>}
    {overlaps.length > 0 && <p role="status" className="rounded-xl bg-amber-100/80 p-4 text-sm [overflow-wrap:anywhere]">
      Posible doble conteo en {overlaps.map(item => item.asset_name + ' · ' + item.broker_name).join(', ')}. La suma incluye tanto el registro manual como el importado. Revisa tus posiciones antes de eliminar un registro.
    </p>}
    {allocationPositions.length > 0 && <PortfolioAllocationChart positions={allocationPositions} rates={chartRates} />}

    {isCurrentSnapshot && <PortfolioPriceChangeNotice changes={priceChanges} />}
    {triiConnected && !needsTriiReauthorization && connectionPanel}
    {totals.size > 0 && <section aria-labelledby="portfolio-total-heading" className="surface-card overflow-hidden [overflow-wrap:anywhere]">
      <div className="grid items-start gap-5 bg-gradient-to-br from-[#dae6cc]/70 via-transparent to-[#f6d59d]/25 p-5 sm:p-6 md:grid-cols-2">
        <div>
          <h2 id="portfolio-total-heading" className="font-serif text-2xl">Acumulado de inversiones</h2>
          <p className="mt-3 text-sm text-ledger-muted">{totals.size === 1 && totals.has('COP') ? 'Valor en COP' : 'Equivalente estimado en COP'}{!copEstimate.complete && ' · Parcial'}</p>
          <p className="mt-1 font-serif text-3xl tabular-nums text-ledger-green sm:text-4xl">{copEstimate.knownCop > 0 || copEstimate.complete ? formatMoney(copEstimate.knownCop,'COP') : 'Sin valor convertible'}</p>
          <p className="mt-2 text-sm">{allocationPositions.length} {allocationPositions.length === 1 ? 'posición' : 'posiciones'} · {selectedDay ? 'Corte del ' + selectedDay : 'Últimos valores disponibles'}</p>
          {allocationPositions.some(item => item.estimated && item.value !== null) && <p className="mt-2 text-sm text-amber-900">Incluye fondos con participaciones aproximadas.</p>}
          {!copEstimate.complete && <p className="mt-2 text-sm text-amber-900">{copEstimate.unvaluedPositions} sin valoración · {copEstimate.missingRates} monedas sin tasa COP.</p>}
        {copEstimate.usedRates.length > 0 && <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ledger-muted">{copEstimate.usedRates.map((rate) => <li key={rate.currency}>1 {rate.currency} = {formatMoney(rate.rateToCop, 'COP')} · referencia {rate.rateDate}</li>)}</ul>}
        </div>
        <div className="min-w-0 divide-y divide-ledger-line border-t border-ledger-line md:border-l md:border-t-0 md:pl-5">
          {Array.from(totals, ([currency,total]) => {
            const group = comparable.get(currency)
            return <article key={currency} className="py-3 first:md:pt-0">
              <h3 className="font-semibold">{currency} · {total.count - total.unvaluedCount} de {total.count} con valoración</h3>
              {(totals.size > 1 || currency !== 'COP') && <p className="text-xl tabular-nums text-ledger-green">{total.count === total.unvaluedCount ? 'Sin valoración' : formatMoney(total.current,currency)}</p>}
              <p className="mt-1 text-sm">Costo de adquisición · {total.investedKnown ? formatMoney(total.invested,currency) : total.invested > 0 ? formatMoney(total.invested,currency) + ' (parcial)' : 'Sin informar'}</p>
              {group && <div className="mt-2 text-sm"><Performance cost={group.cost} value={group.value} code={currency} />{group.count} de {total.count} posiciones comparables</div>}
            </article>
          })}
        </div>
      </div>
      <details className="border-t border-ledger-line px-5 py-3 text-sm">
        <summary className="cursor-pointer font-medium text-ledger-green">¿Qué incluye este valor?</summary>
        <p className="mt-2">{isCurrentSnapshot ? 'Incluye posiciones manuales e importadas con valoración. Evita registrar dos veces el mismo activo del mismo broker.' : 'Solo incluye posiciones importadas del día seleccionado.'} La variación compara posiciones abiertas con costo conocido y positivo. Excluye ventas y dividendos. El acumulado no cambia tus presupuestos.</p>
      </details>
    </section>}
    <PortfolioPanels key={journalUrl(journalPage) + (filters.saved ?? '') + (filters.view ?? '')}
      initial={filters.view === 'positions' ? 'holdings' : filters.journal || ['activity','linked_trade'].includes(filters.saved ?? '') ? 'records' : filters.saved ? 'holdings' : undefined}
      panels={[
        ...(snapshots.length ? [{ id: 'history', title: 'Evolución por broker', hint: 'Compara el portafolio o el precio de un activo entre cortes diarios.', content: <>
      {history.flat().some(Boolean) ? history : <p className="mt-2 text-sm">Necesitas cortes de dos días distintos para ver la evolución.</p>}
      <form action="/inversiones" method="get" className="mt-3 flex flex-wrap items-end gap-2"><label className="text-xs text-ledger-muted">Consultar corte<select name="day" defaultValue={selectedDay ?? ''} className="input mt-1 block min-w-48"><option value="">Actual</option>{availableDays.map(day => <option key={day} value={day}>{formatDate(`${day}T12:00:00-05:00`)}</option>)}</select></label><button className="btn btn-secondary">Ver</button></form>
        </> }] : []),
        ...(allocationPositions.length ? [{ id: 'holdings', title: 'Posiciones (' + allocationPositions.length + ')', hint: 'Consulta el valor y el origen de cada inversión.', content: <>
      {importedPositions.some(p => p.asset_type === 'stock' || p.asset_type === 'etf') && <div className="mt-4" aria-labelledby="broker-stocks">
      <h2 id="broker-stocks" className="font-serif text-lg">Acciones y ETF en tus brokers</h2>
      <p className="mt-1 text-sm text-ledger-muted">El broker puede informar cantidades, moneda y, cuando está disponible, el precio por unidad o valor total. Las cotizaciones confirmadas entran en el gráfico; los activos sin precio se muestran con su cantidad.</p>
      <p className="mt-1 text-xs leading-5 text-ledger-muted">Cada corte guarda la hora de consulta. Las cotizaciones pueden ser diferidas y, con el mercado cerrado, reflejar el último precio disponible.</p>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">{importedPositions.filter(p => p.asset_type === 'stock' || p.asset_type === 'etf').map(p => <li key={p.id} className="min-w-0 break-words rounded-xl border border-ledger-line bg-ledger-canvas/60 p-4">
        <strong>{p.asset_name}</strong>
        <p className="text-sm">{snapshotById.get(p.snapshot_id)?.broker_name} · {p.provider_asset_id.startsWith('trii:us:') ? 'EE. UU. · ' : p.provider_asset_id.startsWith('trii:local:') ? 'Mercado local · ' : ''}{p.currency_code}</p>
        <p className="my-2 text-xl font-semibold text-ledger-green">{p.quantity.toLocaleString('es-CO',{maximumFractionDigits:12})} {p.asset_type === 'etf' ? 'unidades' : p.quantity === 1 ? 'acción' : 'acciones'}</p>
        <p className="text-sm">{p.current_value === null ? 'Cotización pendiente' : formatMoney(p.current_value,p.currency_code)}{p.unit_price !== null && p.unit_price !== undefined && <span className="block text-xs text-ledger-muted">{formatMoney(p.unit_price,p.currency_code)} por {p.asset_type === 'etf' ? 'unidad' : 'acción'}</span>}</p>
        <p className="mt-1 text-xs leading-5 text-ledger-muted">{quoteFreshnessLabel(p, snapshotById.get(p.snapshot_id)?.broker_name ?? 'broker')}</p>
        {p.cost_basis !== null && p.cost_basis > 0 && <Performance cost={p.cost_basis * p.quantity} value={p.current_value} code={p.currency_code} />}
        {p.change_pct !== null && <p className={`mt-1 text-sm font-semibold ${p.change_pct < 0 ? 'text-red-800' : 'text-ledger-green'}`}>{p.change_pct > 0 ? '+' : ''}{p.change_pct.toLocaleString('es-CO',{maximumFractionDigits:2})}% desde {formatDateTime(p.change_compared_at ?? '')}</p>}
      </li>)}</ul>
      </div>}
      {importedPositions.some(p => p.asset_type !== 'stock' && p.asset_type !== 'etf') && <div className="mt-5 border-t border-ledger-line pt-4"><h2 className="font-serif text-lg">Fondos y otros activos</h2><div className="mt-3 grid gap-3 sm:grid-cols-2">{importedPositions.filter(p => p.asset_type !== 'stock' && p.asset_type !== 'etf').map(item => { const snapshot = snapshotById.get(item.snapshot_id); return <article key={item.id} className="rounded-xl border border-ledger-line bg-ledger-paper/80 p-4"><div className="flex justify-between gap-3"><h3 className="font-semibold">{item.asset_name}</h3><span className="text-xs">{item.currency_code}</span></div><p className="mt-1 text-sm text-ledger-muted">{assetLabels[item.asset_type] ?? item.asset_type} · {item.asset_type === 'fund' || item.asset_type === 'cash' ? 'Saldo informado' : item.quantity > 0 ? item.quantity.toLocaleString('es-CO') + ' unidades' : 'Sin cantidad informada'} · {snapshot?.broker_name ?? 'Broker'}</p><p className="mt-2 text-sm">{item.current_value === null ? 'Sin valoración informada' : formatMoney(item.current_value,item.currency_code)}</p></article>})}</div></div>}
      {isCurrentSnapshot && positions.length > 0 && <div className="mt-5 border-t border-ledger-line pt-4"><h2 className="font-serif text-lg">Posiciones manuales</h2>{Array.from(groupManualPositions(positions).entries()).map(([currency, rows]) => <ManualCurrencyGroup imported={imported} held={held} triiConnected={triiConnected} key={currency} currency={currency} rows={rows} today={today} marketAccess={marketAccess} />)}</div>}
        </> }] : []),
        ...(movements.length ? [{ id: 'imported', title: 'Movimientos del broker', hint: 'Últimos movimientos importados. No afectan tus presupuestos.', content: <ul className="mt-3 divide-y divide-ledger-line">{movements.map((movement) => <li key={movement.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span className="font-medium text-ledger-text">{movementLabel(movement.movement_type)} · {movement.broker_name}{movement.asset_name ? ` · ${movement.asset_name}` : movement.ticker ? ` · ${movement.ticker}` : ''}</span><span className="text-ledger-muted">{movement.amount !== null ? formatMoney(movement.amount, movement.currency_code) : ''}{movement.quantity !== null ? ` · ${movement.quantity.toLocaleString('es-CO')} unidades` : ''} · {formatDate(movement.occurred_at)}</span></li>)}</ul> }] : []),
        { id: 'records', title: 'Mis operaciones', hint: 'Compras, ventas y otros movimientos que anotaste a mano.', content: <>
      {summary.error ? <p role="alert">No pudimos calcular el resultado de tus operaciones. Vuelve a cargar el portafolio.</p> :
        Boolean(summary.data?.length) && <section className="my-4">
          <h3 className="font-semibold">Resultado de tus operaciones</h3>
          <p className="text-sm text-ledger-muted">Incluye todas las fechas, independientemente del corte del broker. El resultado bruto excluye ventas sin costo, dividendos y comisiones.</p>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">{summary.data?.map(row =>
            <article className="rounded-xl bg-ledger-canvas/70 p-4 text-sm" key={row.currency_code}>
              <h4 className="font-semibold">{row.currency_code}</h4>
              {row.sales > 0 && <>
                <p>Resultado bruto realizado</p>
                <strong className="text-xl tabular-nums">{row.gross === null ? 'Sin costo registrado' : formatMoney(row.gross,row.currency_code)}</strong>
                <p>{row.priced_sales} de {row.sales} ventas con costo</p>
              </>}
              <p>Dividendos · {formatMoney(row.dividends,row.currency_code)}</p>
              <p>Comisiones · {formatMoney(row.fees,row.currency_code)}</p>
    </article>)}</div>
        </section>}
      {activity.error ? <p role="alert">No se pudo consultar el historial.</p> : <nav aria-label="Operaciones manuales" className="my-3 flex flex-wrap items-center justify-between gap-3 text-sm">
        <span>{activity.data?.length ? (start + 1) + '–' + (start + activity.data.length) + ' de ' + activity.count + ' operaciones' : journalPage > 1 ? 'Esta página ya no tiene operaciones.' : 'Todavía no hay operaciones manuales.'}</span>
        {journalPage > 1 && <a className="underline" href={journalUrl(activity.data?.length ? journalPage - 1 : 1)}>Ver más recientes</a>}
        {start + 50 < (activity.count ?? 0) && <a className="underline" href={journalUrl(journalPage + 1)}>Ver anteriores</a>}
      </nav>}
      {activity.data?.map(row => <form key={row.id} action={recordActivity} className="flex flex-wrap items-center justify-between gap-2 border-t py-2 text-sm">
        <span className="break-words">{row.occurred_at} · {movementLabel(row.movement_type)} · {row.broker_name} · {row.asset_name} · {formatMoney(row.amount,row.currency_code)} {row.currency_code}{row.sold_cost !== null && <span className="block">Costo {formatMoney(row.sold_cost,row.currency_code)} · Resultado bruto {formatMoney(row.amount - row.sold_cost,row.currency_code)}</span>}{row.quantity && ' · ' + row.quantity + ' unidades'}</span>
        {row.position_id ? <span className="text-xs text-ledger-muted">Actualizó una posición · no se elimina por separado</span> : <button className="btn btn-secondary" name="remove" value={row.id}>Eliminar registro</button>}
      </form>)}
        </> },
      ]} />

  </div>
}

function ManualCurrencyGroup({ currency, rows, today, marketAccess, imported, held, triiConnected }: { imported:ImportedIdentity[]; held:HeldIdentity[]; triiConnected:boolean; marketAccess: boolean; currency: string; rows: Position[]; today: string }) {
  const invested = rows.reduce((sum, item) => sum + item.quantity * item.cost_basis, 0)
  const valuedRows = rows.filter((item) => item.current_value !== null)
  const current = valuedRows.reduce((sum, item) => sum + Number(item.current_value), 0)
  const comparable = manualComparison(rows)
  return <div className="space-y-3 rounded-2xl border border-ledger-line bg-ledger-canvas/50 p-4 sm:p-5">
    <header className="flex flex-wrap justify-between gap-3"><div><h3 className="text-lg font-semibold text-ledger-text">{currency} · Manual</h3><p className="text-sm text-ledger-muted">{rows.length} {rows.length === 1 ? 'posición' : 'posiciones'}</p></div><div className="text-right text-sm"><p>Costos registrados: <strong>{formatMoney(invested, currency)}</strong></p><p>Valor conocido: <strong>{valuedRows.length ? formatMoney(current, currency) : 'Sin valoración'}</strong></p>{comparable.count > 0 && <><p className={comparable.value - comparable.cost < 0 ? 'text-red-800' : 'text-ledger-green'}>Variación frente al costo: <strong>{formatMoney(comparable.value - comparable.cost, currency)}</strong></p><p className="text-xs text-ledger-muted">{comparable.count} de {rows.length} posiciones con valor y costo comparables</p></>}</div></header>
    <div className="grid gap-3">{rows.map((item) => <article key={item.id} className="rounded-xl border border-ledger-line bg-ledger-paper/80 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h4 className="font-semibold text-ledger-text">{item.asset_name}{item.ticker && <span className="ml-2 text-sm font-normal text-ledger-muted">{item.ticker}</span>}</h4><p className="text-sm text-ledger-muted">{item.broker_name} · {assetLabels[item.asset_type] ?? item.asset_type}{item.asset_type === 'fund' ? '' : ` · ${item.quantity.toLocaleString('es-CO')} unidades`}</p><p className="mt-1 text-xs text-ledger-muted">{item.asset_type === 'fund' ? <>Aporte registrado {formatMoney(item.cost_basis, currency)}{item.contribution_date && ` · ${item.contribution_date}`}</> : <>Costo unitario {formatMoney(item.cost_basis, currency)} · costo total {formatMoney(item.cost_basis * item.quantity, currency)}</>}</p>{item.current_value !== null && <p className="mt-1 text-sm">{item.pricing_key ? 'Último valor registrado' : 'Valor manual'}: <strong>{formatMoney(item.current_value, currency)}</strong>{item.valued_at && <span className="ml-2 text-xs text-ledger-muted">Actualizado {formatDate(item.valued_at)}</span>}{item.valued_at && Date.parse(`${today}T00:00:00Z`) - Date.parse(`${item.valued_at.slice(0, 10)}T00:00:00Z`) > 30 * 86_400_000 && <span className="ml-2 rounded-full bg-amber-100 px-2 py-1 text-xs text-amber-900">Valor de más de 30 días</span>}</p>}{item.change_pct !== null && <p className={`mt-1 text-sm font-semibold ${item.change_pct < 0 ? 'text-red-800' : 'text-ledger-green'}`}>{item.change_pct > 0 ? '+' : ''}{item.change_pct.toLocaleString('es-CO', { maximumFractionDigits: 2 })}% desde la valoración anterior</p>}<Performance cost={item.quantity * item.cost_basis} value={item.current_value} code={currency} />{item.notes && <p className="mt-2 text-sm text-ledger-muted">{item.notes}</p>}</div><div className="flex gap-2"><details><summary className="btn btn-secondary cursor-pointer">Actualizar</summary><PortfolioPositionForm imported={imported} held={held} triiConnected={triiConnected} marketAccess={marketAccess} position={item} currency={currency} compact /></details><form action={deletePortfolioPosition}><input type="hidden" name="id" value={item.id} /><button className="btn btn-secondary" aria-label={`Eliminar ${item.asset_name}`}>Eliminar</button></form></div></div>
              {['fund','stock','etf'].includes(item.asset_type) && <div className="mt-3 border-t border-ledger-line pt-3 text-sm">
        {item.pricing_key && <form action={linkPrice}>
          <input type="hidden" name="id" value={item.id} /><input type="hidden" name="version" value={item.updated_at} />
          {item.pricing_key.startsWith('trii:watch:') && <p role="status">{item.price_checked_at ? 'Último intento de consulta: ' + formatDateTime(item.price_checked_at) + '. El valor mostrado puede ser anterior si no hubo una cotización nueva.' : 'Pendiente de la próxima sincronización con Trii.'}</p>}
          <p>Fuente de seguimiento · {item.fund_units ? 'SFC · ' + item.fund_units.toLocaleString('es-CO',{maximumFractionDigits:10}) + ' participaciones' : 'Trii · ' + item.pricing_key.split(':').at(-1)}</p>
          {item.fund_units_estimated && <p role="status" className="mt-2 rounded-lg bg-amber-100/80 p-3 text-amber-900">Valoración aproximada: las participaciones o la clase necesitan confirmación. Revísalas en tu extracto para obtener un valor más preciso.</p>}
          {item.pricing_key.startsWith('sfc:') && <p className="mt-2 text-ledger-muted">La SFC actualiza el valor por participación, pero no informa tus aportes ni retiros. Si cambian tus participaciones, vuelve a vincular el fondo con las unidades actuales.</p>}
          <p>Si falta el precio, se conserva el último valor. Al editar, confirma la fuente para mantenerla activa.</p>
          <button className="underline" name="mode" value="manual">Desactivar actualización</button>
        </form>}
        {item.asset_type === 'fund' ? <form action={linkPrice}>
          <input type="hidden" name="id" value={item.id} /><input type="hidden" name="version" value={item.updated_at} />
          <input type="hidden" name="mode" value="fund" /><FundUnitCalculator linkCurrency={currency} />
        </form> : !item.pricing_key && <p>{marketAccess && ['COP','USD'].includes(currency) ? 'En Actualizar puedes activar el precio por símbolo, aunque tengas la acción en otro broker.' : 'La valoración de esta posición es manual.'}</p>}
      </div>}
    </article>)}</div>
  </div>
}

function groupManualPositions(positions: Position[]) {
  const grouped = new Map<string, Position[]>()
  for (const position of positions) grouped.set(position.currency_code, [...(grouped.get(position.currency_code) ?? []), position])
  return grouped
}

async function readAllSnapshots(supabase: Awaited<ReturnType<typeof createClient>>) {
  const snapshots: Snapshot[] = []
  const pageSize = 500
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase.from('portfolio_snapshots')
      .select('id, captured_at, provider, broker_name, connection_id')
      .order('captured_at', { ascending: false })
      .range(from, from + pageSize - 1)
    if (error) throw new Error('Portfolio history could not be loaded')
    snapshots.push(...((data ?? []) as Snapshot[]))
    if (!data || data.length < pageSize) return snapshots
  }
}

function latestSnapshotPerConnection(snapshots: Snapshot[]) {
  const latest = new Map<string, Snapshot>()
  for (const snapshot of snapshots) {
    const key = snapshot.connection_id ?? `${snapshot.provider}:${snapshot.broker_name}`
    if (!latest.has(key)) latest.set(key, snapshot)
  }
  return Array.from(latest.values())
}

function bogotaDate(value: string) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value))
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

function formatDate(value: string) {
  if (!value || !Number.isFinite(Date.parse(value))) return 'fecha no disponible'
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeZone: 'America/Bogota' }).format(new Date(value))
}

function formatDateTime(value: string) {
  if (!value || !Number.isFinite(Date.parse(value))) return 'fecha no disponible'
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' }).format(new Date(value))
}

function quoteFreshnessLabel(position: ImportedPosition, brokerName: string) {
  if (position.quoted_at) {
    const market = position.market_open === false ? 'mercado cerrado · último precio disponible' : `cotización consultada a ${brokerName}`
    const delayed = position.quote_delayed ? ' · diferida por el proveedor' : ''
    const time = ` · ${formatDateTime(position.quoted_at)}`
    const brokerTotal = position.price_source === 'broker' ? `Saldo total informado por ${brokerName} · ` : ''
    return `${brokerTotal}${market}${delayed}${time}`
  }
  if (position.price_source === 'broker') return `Saldo informado por ${brokerName}`
  if (position.price_source === 'derived') return `Valor calculado con el precio por unidad informado por ${brokerName}`
  return 'Valor informado por el broker'
}



function movementLabel(type: string) {
  return ({ buy: 'Compra', sell: 'Venta', dividend: 'Dividendo', deposit: 'Depósito', withdrawal: 'Retiro', fee: 'Comisión' } as Record<string, string>)[type] ?? 'Movimiento'
}

function triiMessage(status: string) {
  return ({
    connected: 'Trii quedó enlazado. Inicia una actualización para traer el primer corte de portafolio.',
    synced: 'Portafolio Trii actualizado.',
    disconnected: 'Trii se desconectó y se borraron sus datos importados de PlaENC.',
    disconnected_provider: 'Los datos importados se borraron de PlaENC, pero Trii no confirmó la revocación. Revisa las aplicaciones conectadas desde tu cuenta de Trii.',
    denied: 'No se autorizó el acceso de lectura a Trii.',
    state: 'La autorización expiró o no coincidió. Intenta enlazar Trii de nuevo.',
    token: 'Trii no completó la autorización. Intenta enlazar tu cuenta otra vez.',
    scope: 'Para importar el portafolio se necesita el permiso de lectura del portafolio. No se aceptan permisos para operar.',
    scope_revoke_failed: 'Trii devolvió permisos inesperados o no se pudo guardar el acceso. Revoca PlaENC desde las aplicaciones conectadas de Trii antes de volver a intentarlo.',
    save: 'No pudimos guardar la conexión cifrada. Intenta de nuevo más tarde.',
    error: 'No pudimos completar la conexión con Trii. Intenta de nuevo más tarde.',
    sync_error: 'No se pudo actualizar el portafolio. Conservamos el último corte disponible.',
    sync_in_progress: 'La actualización ya está en curso. Conservamos el último corte disponible; vuelve a intentarlo en un momento.',
    sync_throttled: 'El portafolio se actualizó hace poco. Espera un minuto antes de solicitar otra lectura.',
    trii_reconnect_required: 'Trii requiere que vuelvas a autorizar el acceso de lectura.',
    trii_read_tools_unavailable: 'PlaENC inició la conexión con Trii, pero aún no pudo consultar tus inversiones. Conservamos el último corte si existe. No necesitas volver a enlazar la cuenta.',
    trii_initialize_failed: 'No se pudo iniciar la sesión de consulta con Trii. Tus posiciones guardadas se conservan. Puedes seguir usando el registro manual.',
    trii_provider_unavailable: 'Trii no respondió correctamente a la consulta. Intenta actualizar más tarde.',
    trii_vault_unavailable: 'No pudimos acceder de forma segura a la conexión. Contacta soporte privado.',
    trii_portfolio_format_unavailable: 'Trii respondió, pero el formato de posiciones todavía no es compatible con PlaENC.',
    not_connected: 'Primero enlaza tu cuenta Trii.',
    disconnect_error: 'No se pudieron borrar todos los datos importados. Vuelve a intentarlo.',
  } as Record<string, string>)[status] ?? 'No se pudo completar la acción de Trii.'
}

function Performance({ cost, value, code }: { cost: number; value: number | null; code: string }) {
  if (value === null || cost <= 0) return null
  const difference = value - cost
  return <span className="block break-words text-sm tabular-nums">Variación frente al costo · {formatMoney(difference, code)} ({(difference / cost).toLocaleString('es-CO', { style: 'percent', maximumFractionDigits: 2, signDisplay: 'exceptZero' })})</span>
}
