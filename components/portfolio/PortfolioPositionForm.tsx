'use client'

import { FundUnitCalculator } from './FundUnitCalculator'
import { useState, useRef } from 'react'
import { savePortfolioPosition, searchInstruments, verifyPrice } from '@/lib/actions/portfolio'
import { canRequestTriiTracking } from '@/lib/portfolio/instrument-candidates'
import { calculateManualPositionValue } from '@/lib/portfolio/manual-unit-value'

import { PortfolioCurrency } from './PortfolioCurrency'

const assetOptions = [['stock', 'Acción'], ['etf', 'ETF'], ['fund', 'Fondo de inversión'], ['crypto', 'Criptoactivo'], ['fixed_income', 'Renta fija'], ['real_estate', 'Inmueble'], ['cash', 'Efectivo'], ['other', 'Otro']] as const

type PositionDraft = {
  pricing_key?: string | null
  id: string
  asset_name: string
  asset_type: string
  broker_name: string
  ticker: string | null
  quantity: number
  cost_basis: number
  current_value: number | null
  currency_code: string
  contribution_date: string | null
  notes: string | null
  valued_at?: string | null
}


type Result = {name:string; ticker:string; figi:string; exchange:string; type:string; currency:string; securityType:string; participation:string; description:string; triiCompatible?:boolean; quoteVerified?:boolean; verifiedPrice?:number|null; lastPrice?:number|null; lastPriceDate?:string|null}
export type ImportedIdentity = {broker:string; name:string; symbol:string|null; currency:string}
// A position the member already holds, used to complete units and cost when the
// same instrument is selected again. No value is invented: absent cost stays
// empty so the member enters what the statement says.
export type HeldIdentity = {name:string; symbol:string|null; currency:string; quantity:number; costBasis?:number|null}
function venue(item:Result) {
  if (item.figi === 'BBG000BD8ZK0') return 'NYSE · EE. UU.'
  return item.exchange === 'US' ? 'EE. UU.' : item.exchange === 'CB' ? 'Colombia' : item.exchange
}

export function PortfolioPositionForm({ position, currency = '', compact = false, marketAccess = false, triiConnected = false, imported = [], held = [] }: {
  marketAccess?: boolean; triiConnected?:boolean; imported?:ImportedIdentity[]; held?:HeldIdentity[]; position?: PositionDraft; currency?: string; compact?: boolean
}) {
  const [assetType,setAssetType] = useState(position?.asset_type ?? 'stock')
  const [name,setName] = useState(position?.asset_name ?? '')
  const [broker,setBroker] = useState(position?.broker_name ?? '')
  const [code,setCode] = useState(currency)
  const [symbol,setSymbol] = useState(position?.ticker ?? '')
  const [units,setUnits] = useState(String(position?.quantity ?? ''))
  const [manualUnitPrice,setManualUnitPrice] = useState('')
  const [cost,setCost] = useState(position && position.asset_type !== 'fund' ? String(position.cost_basis) : '')
  const [query,setQuery] = useState('')
  const [market,setMarket] = useState('auto')
  const [results,setResults] = useState<Result[]|null>()
  const [selected,setSelected] = useState<Result>()
  const [quote,setQuote] = useState<Awaited<ReturnType<typeof verifyPrice>>>()
  // Price already returned by the search preview for this candidate. It is a
  // Trii price, so the form can show it immediately and keep it if the extra
  // verification call fails.
  const [previewPrice,setPreviewPrice] = useState<number>()
  const [busy,setBusy] = useState('')
  const generation = useRef(0)
  const isFund = assetType === 'fund'
  const equity = ['stock','etf'].includes(assetType)
  const same = position && position.asset_name === name && position.currency_code === code && position.asset_type === assetType && (position.ticker ?? '') === symbol
  const needsNewValue = Boolean(same && position && assetType !== 'fund' && position.current_value !== null
    && Number(units) !== Number(position.quantity))
  const watch = same && position.pricing_key?.startsWith('trii:watch:') ? position.pricing_key.split(':').at(-1) : undefined
  // When a live preview fails, show the member's own last stored unit price for
  // the same symbol instead of claiming no price exists. It is historical
  // evidence, not a new quote.
  const storedUnitPrice = position && selected?.ticker && position.ticker
    && selected.ticker.toUpperCase() === position.ticker.toUpperCase()
    && position.currency_code === selected.currency && position.quantity > 0 && position.current_value !== null
    ? position.current_value / position.quantity : null
  const priorPrice = selected?.lastPrice ?? storedUnitPrice
  const priorDate = selected?.lastPriceDate ?? (storedUnitPrice !== null ? position?.valued_at ?? null : null)
  const unitPrice = quote?.price ?? previewPrice
  const total = unitPrice && Number(units)>0 ? Number((unitPrice * Number(units)).toFixed(6)) : ''
  const manualTotal = calculateManualPositionValue(units, manualUnitPrice)
  const selectedWatch = selected && canRequestTriiTracking(selected, symbol, code, assetType, marketAccess)
    ? symbol : undefined
  const followSymbol = quote || previewPrice !== undefined ? symbol : watch ?? selectedWatch
  const duplicate = imported.some(row => row.broker.trim().toUpperCase() === broker.trim().toUpperCase() && row.currency === code
    && ((symbol && row.symbol?.toUpperCase() === symbol) || (name && row.name.toUpperCase() === name.trim().toUpperCase())))

  function reset() {
    generation.current++
    setSelected(undefined)
    setQuote(undefined)
    setPreviewPrice(undefined)
    setResults(undefined)
    setBusy('')
    setManualUnitPrice('')
  }
  function clearSelectedIdentity() {
    reset()
    setName('')
    setSymbol('')
    setCode('')
  }
  async function search() {
    reset()
    if (!query.trim()) return
    const id = generation.current
    setBusy('search')
    try {
      const items = await searchInstruments(query,market)
      if (generation.current === id) setResults(items as Result[]|null)
    } catch { if (generation.current === id) setResults(null) }
    finally { if (generation.current === id) setBusy('') }
  }
  async function choose(item:Result) {
    // Choosing another instrument starts a fresh valuation; keeping the previous
    // units and cost would silently attribute them to the new asset.
    const changedInstrument = !selected || selected.ticker !== item.ticker
      || selected.exchange !== item.exchange || selected.currency !== item.currency
    reset()
    const id = generation.current
    setSelected(item)
    setName(item.name)
    setSymbol(item.ticker || item.figi)
    setAssetType(item.type)
    setCode(item.currency)
    if (!position && changedInstrument) {
      setUnits('')
      setCost('')
    }
    setPreviewPrice(item.quoteVerified && item.verifiedPrice ? item.verifiedPrice : undefined)
    // Selecting an instrument the member already holds completes units and cost
    // from that position instead of forcing a retype. An edited position keeps
    // its own units and cost.
    const heldMatch = !position && held.find(row => row.currency === item.currency
      && (row.symbol && item.ticker
        ? row.symbol.toUpperCase() === item.ticker.toUpperCase()
        : row.name.trim().toUpperCase() === item.name.trim().toUpperCase()))
    if (heldMatch && !isFund) {
      setUnits(String(heldMatch.quantity))
      if (heldMatch.costBasis !== null && heldMatch.costBasis !== undefined) setCost(String(heldMatch.costBasis))
    }
    if (!marketAccess || item.type === 'fund' || !item.currency || !['US','CB'].includes(item.exchange)) return
    setBusy('price')
    try {
      const value = await verifyPrice(item.ticker,item.exchange,item.currency)
      if (generation.current === id) setQuote(value)
    } catch { if (generation.current === id) setQuote(null) }
    finally { if (generation.current === id) setBusy('') }
  }

  return <form action={savePortfolioPosition} className={'mt-4 grid min-w-0 gap-4 text-sm [overflow-wrap:anywhere] sm:grid-cols-2 ' + (compact ? 'rounded-xl border border-ledger-line bg-ledger-paper p-3' : '')}>
    {position && <input type="hidden" name="id" value={position.id} />}
    <section className="min-w-0 rounded-xl border border-ledger-line bg-ledger-canvas/70 p-4 sm:col-span-2">
      <label className="block font-semibold">Buscar por nombre o símbolo
        <input className="input mt-2 w-full" maxLength={80} placeholder="Ej. Nubank, TSM o Acciones y Valores" value={query}
          onChange={e=>{clearSelectedIdentity();setQuery(e.target.value)}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void search()}}} />
      </label>
      <div className="my-2 flex flex-wrap gap-2">
        <select className="input min-w-0 flex-1" aria-label="Mercado de búsqueda" value={market} onChange={e=>{clearSelectedIdentity();setMarket(e.target.value)}}>
          <option value="auto">Automático</option><option value="US">EE. UU.</option><option value="CB">Colombia</option><option value="world">Global</option>
        </select>
        <button type="button" className="btn btn-primary" disabled={!query.trim() || busy==='search'} onClick={search}>{busy==='search'?'Buscando…':'Buscar'}</button>
      </div>
      <details><summary className="cursor-pointer underline">¿Qué es el símbolo?</summary>Es el código del activo en una bolsa, como NU para Nu Holdings. Usa solo nombres públicos. OpenFIGI recibe la consulta y los filtros. Para fondos colombianos revisa la entidad y la clase en la SFC. También puedes completar los datos a mano.</details>
      <p role="status" className="mt-2">{results===null?'No pudimos consultar el catálogo. Intenta de nuevo o completa los datos abajo.':results?.length===0?'Sin coincidencias confirmadas. Prueba otro mercado o registra el activo a mano.':results?.length?'Elige el instrumento de tu extracto. Revisa el mercado y la moneda.':''}</p>
      <ul className="max-h-72 divide-y divide-ledger-line overflow-auto">{results?.map(item=><li key={item.figi+':'+item.participation}>
        <button type="button" className="w-full rounded-lg p-3 text-left hover:bg-ledger-paper focus-visible:underline" onClick={()=>choose(item)}>
          <strong className="block">{item.name}</strong>
          {item.description!==item.name && <span className="block">{item.description}</span>}
          {item.ticker || 'Sin símbolo'} · {venue(item)} · {item.currency || 'Moneda por confirmar'} · {assetOptions.find(a=>a[0]===item.type)?.[1]} {item.securityType==='ADR'?'· ADR':''}
          <span className="mt-1 block text-xs">{item.triiCompatible===true?'Compatible con Trii':item.triiCompatible===false?'Trii no cubre este mercado':'Compatibilidad con Trii sin confirmar'} · {item.quoteVerified&&item.verifiedPrice!==null&&item.verifiedPrice!==undefined?'Precio Trii '+Number(item.verifiedPrice).toLocaleString('es-CO')+' '+item.currency:item.lastPrice!==undefined&&item.lastPrice!==null?'Valor guardado '+Number(item.lastPrice).toLocaleString('es-CO')+' '+item.currency+(item.lastPriceDate?' · '+new Date(item.lastPriceDate).toLocaleDateString('es-CO'):''):'Sin valoración'}</span>
          <span className="block text-xs">{item.participation?'Código '+item.figi+' · Clase '+item.participation:item.figi}</span>
        </button>
      </li>)}</ul>
      <div role="status">{selected && <p className="mt-2 font-semibold">{selected.name} · {venue(selected)} · {selected.figi}</p>}
      {selected && equity && (busy==='price'?'Verificando precio de Trii…':quote?<p>Precio Trii · {quote.price.toLocaleString('es-CO',{maximumFractionDigits:10})} {code} por unidad{quote.delayed?' · Con retraso':''}{quote.open===false?' · Mercado cerrado':''}</p>:previewPrice!==undefined?<p>Precio Trii · {previewPrice.toLocaleString('es-CO',{maximumFractionDigits:10})} {code} por unidad.</p>:priorPrice!==null?<p>Sin cotización de Trii ahora · valor guardado {priorPrice.toLocaleString('es-CO',{maximumFractionDigits:10})} {code}{priorDate?' · '+new Date(priorDate).toLocaleDateString('es-CO'):''}. No es una cotización nueva.</p>:<p>{triiConnected?'Sin valoración de Trii para este símbolo':'Trii no conectado'}. Puedes ingresar el valor manualmente.</p>)}</div>
      {equity && followSymbol && <>
        <input type="hidden" name="market_symbol" value={followSymbol ?? ''} />
        <label className="mt-3 flex items-start gap-2"><input type="checkbox" name="follow_price" key={symbol+code+assetType} defaultChecked={Boolean(watch)} />
          Intentar actualizar el precio de {followSymbol} en cada sincronización de Trii. Si no hay cotización, se conserva el último valor disponible.</label>
        {!quote && previewPrice === undefined && !watch && <p className="mt-2 text-xs text-ledger-muted">Aún no confirmamos un precio para este instrumento. Puedes activar el seguimiento y guardar un valor manual mientras Trii consigue una cotización compatible.</p>}
      </>}
    </section>
    <label>Nombre del activo<input className="input mt-1 w-full" name="asset_name" required maxLength={120} value={name} onChange={e=>{reset();setName(e.target.value)}} /></label>
    <label>Tipo de inversión<select className="input mt-1 w-full" name="asset_type" value={assetType} onChange={e=>{reset();setAssetType(e.target.value)}}>{assetOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <label>{isFund?'Identificador del fondo':'Símbolo o FIGI'} (opcional)<input className="input mt-1 w-full" name="ticker" maxLength={24} value={symbol} onChange={e=>{reset();setSymbol(e.target.value.toUpperCase())}} /></label>
    <PortfolioCurrency key={selected?.figi ?? 'manual'} value={code} onChange={v=>{if(!isFund && selected?.currency) reset();setCode(v)}} />
    <label className="sm:col-span-2">Bróker o custodio<input className="input mt-1 w-full" name="broker_name" required maxLength={100} value={broker} onChange={e=>setBroker(e.target.value)} placeholder="Entidad donde mantienes la inversión" /></label>
    {duplicate && <p role="alert" className="rounded-lg bg-amber-100 p-3 text-amber-900 sm:col-span-2">Este bróker ya importó una posición coincidente. Si la guardas también a mano, podrías contarla dos veces.</p>}
    {isFund ? <>
      <label className="text-sm">Aporte registrado<input className="input mt-1 w-full" name="contribution_amount" type="number" required min="0.000001" step="any" defaultValue={position?.asset_type === 'fund' ? position.cost_basis : undefined} /><span className="mt-1 block text-xs text-ledger-muted">Monto aportado, en la moneda del fondo.</span></label>
      <label className="text-sm">Fecha del aporte<input className="input mt-1 w-full" name="contribution_date" type="date" required defaultValue={position?.contribution_date ?? undefined} /></label>
      <FundUnitCalculator key={symbol+name} currency={code} initialCode={selected?.participation ? symbol : undefined} initialKind={selected?.participation} />
    </> : <>
      <label className="text-sm">Unidades<input className="input mt-1 w-full" name="quantity" type="number" required min="0.0000000001" step="any" value={units} onChange={e=>setUnits(e.target.value)} /></label>
      <label className="text-sm">Costo por unidad<input className="input mt-1 w-full" name="cost_basis" type="number" required min="0" step="any" value={cost} onChange={e=>setCost(e.target.value)} /></label>
    </>}

    {equity && !unitPrice && <label className="sm:col-span-2">Precio manual por unidad (opcional)
      <input className="input mt-1 w-full" type="number" min="0.0000000001" step="any" value={manualUnitPrice} onChange={e=>setManualUnitPrice(e.target.value)} />
      <span className="mt-1 block text-xs text-ledger-muted">Si conoces el precio en {code || 'la moneda del activo'}, calcúlalo con tus unidades. Es una valoración ingresada por ti y no se actualiza sola.</span>
    </label>}

    <label className="sm:col-span-2">{unitPrice || manualTotal !== null?'Valor calculado · '+code:'Valor total actual (opcional)'}
      {unitPrice || manualTotal !== null?<input className="input mt-1 w-full" name="current_value" value={unitPrice ? total : manualTotal ?? ''} readOnly placeholder="Ingresa las unidades" />:
      <input key={symbol+code+assetType} className="input mt-1 w-full" name="current_value" type="number" min="0" step="any" required={needsNewValue} placeholder={!needsNewValue && same && position.current_value !== null ? 'Conservar ' + position.current_value.toLocaleString('es-CO',{maximumFractionDigits:6}) + ' ' + code : ''} />}
      {needsNewValue && <span className="mt-1 block text-sm text-amber-900">Cambiaste las unidades. Indica el nuevo valor total o usa un precio por unidad para calcularlo; el total anterior correspondía a otra cantidad.</span>}
    </label>
    <label className="text-sm sm:col-span-2">Nota (opcional)<textarea className="input mt-1 w-full" name="notes" maxLength={500} defaultValue={position?.notes ?? ''} rows={2} /></label>
    <button disabled={Boolean(busy)} className="btn btn-primary sm:col-span-2 sm:justify-self-start">{position ? 'Guardar posición' : 'Guardar posición manual'}</button>
  </form>
}
