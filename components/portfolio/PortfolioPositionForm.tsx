'use client'

import { useState, useRef } from 'react'
import { savePortfolioPosition, searchInstruments } from '@/lib/actions/portfolio'

const assetOptions = [['stock', 'Acción'], ['etf', 'ETF'], ['fund', 'Fondo de inversión'], ['crypto', 'Criptoactivo'], ['fixed_income', 'Renta fija'], ['real_estate', 'Inmueble'], ['cash', 'Efectivo'], ['other', 'Otro']] as const

type PositionDraft = {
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
}

export function PortfolioPositionForm({ position, currency = 'USD', compact = false }: { position?: PositionDraft; currency?: string; compact?: boolean }) {
  const [assetType, setAssetType] = useState(position?.asset_type ?? 'stock')
  const isFund = assetType === 'fund'
  const query = useRef<HTMLInputElement>(null)
  const [results, setResults] = useState<Awaited<ReturnType<typeof searchInstruments>>>()
  const [busy, setBusy] = useState(false)
  const generation = useRef(0)

  return <form action={savePortfolioPosition} className={compact ? 'mt-3 grid min-w-64 gap-3 rounded-xl border border-ledger-line bg-ledger-paper p-4 sm:min-w-96 sm:grid-cols-2' : 'mt-5 grid gap-4 sm:grid-cols-2'}>
    {position && <input type="hidden" name="id" value={position.id} />}
    {!position && ['stock','fund','etf'].includes(assetType) && <details className="min-w-0 text-sm sm:col-span-2">
      <summary className="cursor-pointer font-medium">Buscar por nombre o símbolo en OpenFIGI</summary>
      <p className="my-2">Elige el tipo de inversión abajo. Solo se envían la búsqueda y el tipo a OpenFIGI. Verifica el mercado y la clase antes de confirmar. Puedes completar el formulario a mano.</p>
      <label>Nombre público o símbolo (mínimo 3 caracteres)<input ref={query} maxLength={80} className="input my-2 w-full" onChange={() => { generation.current++; setResults(undefined) }} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} /></label>
      <button className="btn btn-secondary" type="button" disabled={busy} onClick={async () => {
        const request = ++generation.current
        setBusy(true)
        try {
          const data = await searchInstruments(query.current?.value ?? '', assetType)
          if (generation.current === request) setResults(data)
        } catch { if (generation.current === request) setResults(null) }
        finally { setBusy(false) }
      }}>{busy ? 'Buscando…' : 'Buscar'}</button>
      <div role="status">{results === null ? 'No se pudo consultar. Revisa el nombre o ingrésalo manualmente.' : results?.length === 0 ? 'Sin coincidencias en la primera página. Prueba un nombre más preciso.' : ''}</div>
      <ul className="max-h-64 divide-y overflow-auto">{results?.map(item => <li className="py-2" key={item.figi}>
        {item.name} · {item.securityType} · {item.ticker} · {item.exchange} · {item.figi}
        <button type="button" className="btn btn-secondary block" onClick={event => {
          const form = event.currentTarget.form!
          const name = form.elements.namedItem('asset_name') as HTMLInputElement
          name.value = item.name
          ;(form.elements.namedItem('ticker') as HTMLInputElement).value = item.figi
          setResults(undefined)
          name.focus()
        }}>Usar este instrumento</button>
      </li>)}</ul>
      <p>Al elegir una opción se copia el nombre y el identificador FIGI. La valoración sigue siendo manual.</p>
    </details>}
    <label className="text-sm">{isFund ? 'Nombre del fondo' : 'Activo'}<input className="input mt-1 w-full" name="asset_name" required maxLength={120} defaultValue={position?.asset_name} placeholder={isFund ? 'Nombre y clase del fondo' : 'Ej. Acción o ETF'} /></label>
    <label className="text-sm">Tipo<select className="input mt-1 w-full" name="asset_type" value={assetType} onChange={(event) => { generation.current++; setResults(undefined); setAssetType(event.target.value) }}>{assetOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label className="text-sm">Broker o custodio<input className="input mt-1 w-full" name="broker_name" required maxLength={100} defaultValue={position?.broker_name} placeholder="Entidad donde mantienes la inversión" /></label>
    <label className="text-sm">{isFund ? 'Identificador del fondo (opcional)' : 'Símbolo o FIGI (opcional)'}<input className="input mt-1 w-full" name="ticker" maxLength={24} defaultValue={position?.ticker ?? ''} /></label>
    {isFund ? <>
      <label className="text-sm">Aporte registrado<input className="input mt-1 w-full" name="contribution_amount" type="number" required min="0.000001" step="any" defaultValue={position?.asset_type === 'fund' ? position.cost_basis : undefined} /><span className="mt-1 block text-xs text-ledger-muted">Monto aportado, en la moneda del fondo.</span></label>
      <label className="text-sm">Fecha del aporte<input className="input mt-1 w-full" name="contribution_date" type="date" required defaultValue={position?.contribution_date ?? undefined} /></label>
      <p className="text-xs leading-5 text-ledger-muted sm:col-span-2">Este registro no calcula participaciones ni rentabilidad. Confirma el nombre y la clase del fondo con tu entidad antes de usar una valoración externa.</p>
    </> : <>
      <label className="text-sm">Unidades<input className="input mt-1 w-full" name="quantity" type="number" required min="0.0000000001" step="any" defaultValue={position?.quantity} /></label>
      <label className="text-sm">Costo por unidad<input className="input mt-1 w-full" name="cost_basis" type="number" required min="0" step="any" defaultValue={position?.cost_basis} /></label>
    </>}
    <label className="text-sm">Valor total actual (opcional)<input className="input mt-1 w-full" name="current_value" type="number" min="0" step="any" defaultValue={position?.current_value ?? ''} /><span className="mt-1 block text-xs text-ledger-muted">Valor total que consultaste en tu entidad. Se marcará como manual, no como cotización en vivo.</span></label>
    <label className="text-sm">Moneda<input className="input mt-1 w-full" name="currency_code" required maxLength={5} defaultValue={position?.currency_code ?? currency} placeholder="USD, COP, USDC…" /></label>
    <label className="text-sm sm:col-span-2">Nota (opcional)<textarea className="input mt-1 w-full" name="notes" maxLength={500} defaultValue={position?.notes ?? ''} rows={2} /></label>
    <button className="btn btn-primary sm:col-span-2 sm:justify-self-start">{position ? 'Guardar posición' : 'Guardar posición manual'}</button>
  </form>
}
