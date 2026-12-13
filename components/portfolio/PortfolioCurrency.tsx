'use client'

import { useState } from 'react'

const common = ['COP','USD','EUR','USDC','USDT','GBP','CAD','MXN','BRL','CLP','PEN','ARS','CHF','JPY','AUD','HKD','CNY','INR']

export function PortfolioCurrency({ value, onChange }: {value?: string; onChange?: (code:string) => void}) {
  const [local,setLocal] = useState('COP')
  const code = value ?? local
  const [custom,setCustom] = useState(Boolean(code && !common.includes(code)))
  const update = onChange ?? setLocal
  return <div className="min-w-0 text-sm">
    <label>Moneda de la inversión
      <select required className="input mt-1 w-full" name={custom ? undefined : 'currency_code'} value={custom ? 'other' : code}
        onChange={e => {setCustom(e.target.value === 'other'); update(e.target.value === 'other' ? '' : e.target.value)}}>
        <option disabled value="">Elige la moneda</option>
        {common.map(c => <option key={c} value={c}>{c}{c === 'USD' ? ' · Dólar estadounidense' : c === 'COP' ? ' · Peso colombiano' : c === 'EUR' ? ' · Euro' : ''}</option>)}
        <option value="other">Otra moneda…</option>
      </select>
    </label>
    {custom && <label>Código de 3 a 5 letras<input className="input w-full" name="currency_code" required pattern="[A-Z]{3,5}" maxLength={5} value={code} onChange={e => update(e.target.value.toUpperCase())} />
      <span>Se guarda en esta inversión. La conversión a COP depende de que exista una tasa disponible.</span></label>}
  </div>
}
