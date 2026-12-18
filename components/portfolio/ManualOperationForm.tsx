'use client'

import { useState } from 'react'
import { recordActivity } from '@/lib/actions/portfolio'
import { OperationFields } from './OperationFields'
import { PortfolioCurrency } from './PortfolioCurrency'

type PositionOption = { id: string; asset_name: string; broker_name: string; currency_code: string; ticker: string | null; asset_type: string; updated_at: string; cost_basis: number }

export function ManualOperationForm({ positions, today, requestId }: { positions: PositionOption[]; today: string; requestId: string }) {
  const [chosen, setChosen] = useState('')
  const [broker, setBroker] = useState('')
  const [asset, setAsset] = useState('')
  const [currency, setCurrency] = useState('COP')
  const [currencyVersion, setCurrencyVersion] = useState(0)
  const [kind, setKind] = useState('buy')
  const [apply, setApply] = useState(false)

  function selectPosition(id: string) {
    setApply(false)
    setChosen(id)
    const position = positions.find(item => item.id === id)
    setBroker(position?.broker_name ?? '')
    setAsset(position?.asset_name ?? '')
    setCurrency(position?.currency_code ?? 'COP')
    setCurrencyVersion(version => version + 1)
  }

  const selected = positions.find(position => position.id === chosen)
  const canApply = Boolean(selected && ['stock','etf'].includes(selected.asset_type) && Number(selected.cost_basis) > 0 && ['buy','sell'].includes(kind))

  return <form action={recordActivity} className="mt-4 min-w-0 space-y-5">
    <div className="rounded-xl border border-ledger-line bg-ledger-canvas/50 p-4 sm:p-5">
      <h4 className="font-semibold text-ledger-text">¿Sobre qué inversión?</h4>
      <p className="mt-1 text-sm text-ledger-muted">Elige una posición manual para completar sus datos o escríbelos tú.</p>
      {positions.length > 0 && <label className="mt-3 block text-sm font-medium">Posición manual (opcional)
      <select className="input mt-1 w-full" value={chosen} onChange={event => selectPosition(event.target.value)}>
        <option value="">Escribir los datos manualmente</option>
        {positions.map(position => <option key={position.id} value={position.id}>{position.asset_name}{position.ticker ? ` · ${position.ticker}` : ''} · {position.broker_name} · {position.currency_code}</option>)}
      </select>
    </label>}
      <p role="status" className="mt-2 text-sm text-ledger-green">{selected ? `Datos cargados de ${selected.asset_name}. Puedes editarlos.` : 'El registro también admite inversiones que no estén en esta lista.'}</p>
      <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2 [&>label]:min-w-0">
        <label>Activo<input className="input mt-1 w-full" name="asset_name" maxLength={120} required value={asset} onChange={event => { setChosen(''); setApply(false); setAsset(event.target.value) }} /></label>
        <label>Broker<input className="input mt-1 w-full" name="broker_name" maxLength={100} required value={broker} onChange={event => { setChosen(''); setApply(false); setBroker(event.target.value) }} /></label>
        <PortfolioCurrency key={currencyVersion} value={currency} onChange={value => { setChosen(''); setApply(false); setCurrency(value) }} />
      </div>
    </div>
    <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2 [&>label]:min-w-0">
      <legend className="mb-3 font-semibold text-ledger-text">Detalles de la operación</legend>
      <OperationFields linked={apply} onKindChange={value => {setKind(value); setApply(false)}} />
      <label>Fecha<input className="input w-full" type="date" max={today} min={apply ? today : undefined} defaultValue={today} name="occurred_at" required /></label>
    </fieldset>
    {canApply && selected && <label className="flex items-start gap-3 rounded-xl border border-ledger-line p-4 text-sm"><input type="checkbox" name="apply_position" checked={apply} onChange={event => setApply(event.target.checked)} />
      <span><strong>Actualizar también esta posición</strong><span className="mt-1 block text-ledger-muted">Solo operaciones de hoy. La compra recalcula el costo promedio; la venta usa el costo promedio registrado. El valor se ajusta con el último precio disponible, que puede tener retraso. Una venta debe dejar unidades en la posición.</span></span>
    </label>}
    {apply && selected && <><input type="hidden" name="position_id" value={selected.id} /><input type="hidden" name="position_version" value={selected.updated_at} /><input type="hidden" name="request_id" value={requestId} /></>}
    <div className="rounded-xl border-l-4 border-ledger-green bg-ledger-canvas/70 p-4 text-sm">
      <strong className="text-ledger-text">Se guarda en Mis operaciones</strong>
      <p className="mt-1 text-ledger-muted">{apply ? 'La operación y la posición se guardarán juntas. El registro vinculado no se puede eliminar por separado.' : 'Este registro no actualiza tus posiciones. Si cambió la cantidad o el costo, edítalos en Posiciones después de guardar.'}</p>
    </div>
    <button className="btn btn-primary w-full sm:w-auto">Guardar en Mis operaciones</button>
  </form>
}
