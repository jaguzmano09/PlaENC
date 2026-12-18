'use client'

import { useState } from 'react'
import { recordActivity } from '@/lib/actions/portfolio'
import { OperationFields } from './OperationFields'
import { PortfolioCurrency } from './PortfolioCurrency'

type PositionOption = { id: string; asset_name: string; broker_name: string; currency_code: string; ticker: string | null }

export function ManualOperationForm({ positions, today }: { positions: PositionOption[]; today: string }) {
  const [chosen, setChosen] = useState('')
  const [broker, setBroker] = useState('')
  const [asset, setAsset] = useState('')
  const [currency, setCurrency] = useState('COP')
  const [currencyVersion, setCurrencyVersion] = useState(0)

  function selectPosition(id: string) {
    setChosen(id)
    const position = positions.find(item => item.id === id)
    setBroker(position?.broker_name ?? '')
    setAsset(position?.asset_name ?? '')
    setCurrency(position?.currency_code ?? 'COP')
    setCurrencyVersion(version => version + 1)
  }

  return <form action={recordActivity} className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2 [&>label]:min-w-0">
    {positions.length > 0 && <label className="sm:col-span-2">Usar datos de una posición manual (opcional)
      <select className="input w-full" value={chosen} onChange={event => selectPosition(event.target.value)}>
        <option value="">Escribir los datos manualmente</option>
        {positions.map(position => <option key={position.id} value={position.id}>{position.asset_name}{position.ticker ? ` · ${position.ticker}` : ''} · {position.broker_name} · {position.currency_code}</option>)}
      </select>
      <span className="block text-sm text-ledger-muted">Completa los datos para tu registro. La operación todavía no modifica la posición ni sus unidades.</span>
    </label>}
    <OperationFields />
    <label>Fecha<input className="input w-full" type="date" max={today} defaultValue={today} name="occurred_at" required /></label>
    <label>Broker<input className="input w-full" name="broker_name" maxLength={100} required value={broker} onChange={event => { setChosen(''); setBroker(event.target.value) }} /></label>
    <label>Activo<input className="input w-full" name="asset_name" maxLength={120} required value={asset} onChange={event => { setChosen(''); setAsset(event.target.value) }} /></label>
    <PortfolioCurrency key={currencyVersion} value={currency} onChange={value => { setChosen(''); setCurrency(value) }} />
    <button className="btn btn-primary">Guardar operación</button>
  </form>
}
