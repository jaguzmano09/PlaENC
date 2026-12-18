'use client'

import { useState } from 'react'

export function OperationFields({onKindChange, linked = false}: {onKindChange?: (value: string) => void; linked?: boolean} = {}) {
  const [kind, setKind] = useState('buy')
  return <>
    <label>Operación
      <select className="input w-full" name="movement_type" value={kind} onChange={event => {setKind(event.target.value); onKindChange?.(event.target.value)}}>
        <option value="buy">Compra</option>
        <option value="sell">Venta</option>
        <option value="dividend">Dividendo</option>
        <option value="fee">Comisión</option>
        <option value="deposit">Aporte</option>
        <option value="withdrawal">Retiro</option>
      </select>
    </label>
    {kind === 'sell' && !linked && <label>Costo total de lo vendido (opcional)
      <input className="input w-full" type="number" min="0.000001" step="0.000001" name="sold_cost" aria-describedby="sale-guide" />
      <span id="sale-guide" className="block text-sm text-ledger-muted">Si vendiste 2 unidades que compraste a 10 cada una, escribe 20. En el monto de venta usa el valor antes de comisiones y regístralas aparte.</span>
    </label>}
    <label>{kind === 'sell' ? 'Monto total de venta' : 'Monto total'}
      <input key={kind} className="input w-full" type="number" min="0.000001" step="0.000001" name="amount" required />
    </label>
    {(kind === 'sell' || kind === 'buy') && <label>Unidades {linked ? '' : '(opcional)'}<input className="input w-full" type="number" min="0.0000000001" step="0.0000000001" name="quantity" required={linked} /></label>}
  </>
}
