'use client'

import { useState } from 'react'
import { lookupFundUnit } from '@/lib/actions/portfolio'

export function FundUnitCalculator({ linkCurrency, initialCode = '', initialKind = '', currency }: {linkCurrency?: string; initialCode?:string; initialKind?:string; currency?:string} = {}) {
  const [code, setCode] = useState(initialCode)
  const [kind, setKind] = useState(initialKind)
  const [units, setUnits] = useState('')
  const [price, setPrice] = useState('')
  const [quote, setQuote] = useState<Awaited<ReturnType<typeof lookupFundUnit>>>()
  const [busy, setBusy] = useState(false)
  const total = Number(units) * Number(price)
  const decimal = /^\d+(?:\.\d+)?$/
  const valid = decimal.test(units) && decimal.test(price) && Number(units) > 0 && Number(price) > 0 && total >= 0.000001 && total <= 1e14
  function clearQuote() {
    setQuote(undefined)
    setPrice('')
  }
  return <details open={initialCode ? true : undefined} onKeyDown={event => {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault()
  }} className="min-w-0 text-sm sm:col-span-2">
    <summary className="cursor-pointer font-medium">{linkCurrency ? 'Vincular precio de la SFC' : 'Calcular valor con las participaciones de mi extracto'}</summary>
    <p className="my-2">Usa las unidades que tienes hoy y el precio de la misma clase y moneda. {linkCurrency ? 'Consulta tu fondo colombiano y confirma la participación.' : 'Puedes consultar un fondo colombiano o escribir el precio de cualquier fondo.'}</p>
    <fieldset disabled={busy} className="grid min-w-0 gap-2 sm:grid-cols-2">
      <legend className="mb-2">Consulta opcional · Superfinanciera de Colombia</legend>
      <label>Código de negocio<input className="input w-full" inputMode="numeric" maxLength={12} readOnly={Boolean(initialCode)} value={code} onChange={e => { clearQuote(); setCode(e.target.value) }} /></label>
      <label>Tipo de participación<input className="input w-full" inputMode="numeric" maxLength={12} value={kind} onChange={e => { clearQuote(); setKind(e.target.value) }} /></label>
      <p className="sm:col-span-2">Solo se envían estos dos códigos públicos a datos.gov.co.</p>
      <button type="button" className="btn btn-secondary" disabled={!/^\d+$/.test(code) || !/^\d+$/.test(kind)} onClick={async () => {
        setBusy(true)
        clearQuote()
        try {
          const result = await lookupFundUnit(code, kind)
          setQuote(result)
          if (result) setPrice(String(result.price))
        } catch { setQuote(null) } finally { setBusy(false) }
      }}>{busy ? 'Consultando…' : 'Consultar valor unitario'}</button>
    </fieldset>
    <div role="status" className="my-2 [overflow-wrap:anywhere]">
      {quote === null && 'No se pudo obtener un valor único. Revisa los códigos o usa el precio de tu extracto.'}
      {quote && <><strong>{quote.name}</strong> · {quote.manager} · Compartimento {quote.compartment}
        <p>Valor unitario de operaciones al {quote.day} · {quote.price.toLocaleString('es-CO',{maximumFractionDigits:10})}</p>
        <p>La fuente no indica moneda. Confirma el fondo, la clase, la fecha y la moneda con tu extracto.</p></>}
    </div>
    <a className="underline" href="https://www.datos.gov.co/d/qhpu-8ixx" target="_blank" rel="noreferrer">SFC · Fondos de inversión colectiva</a> · <a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>
    <div className="my-3 grid gap-2 sm:grid-cols-2">
      <label>Participaciones actuales (sin miles)<input className="input w-full" inputMode="decimal" value={units} onChange={e => setUnits(e.target.value.replace(',', '.'))} /></label>
      <label>Precio por unidad (sin miles)<input disabled={busy || Boolean(linkCurrency)} className="input w-full" inputMode="decimal" value={price} onChange={e => { setQuote(undefined); setPrice(e.target.value.replace(',', '.')) }} /></label>
    </div>
    {valid && <p role="status">Valor calculado · <strong>{total.toLocaleString('es-CO',{maximumFractionDigits:6})}</strong></p>}
    {linkCurrency ? <>
      <input type="hidden" name="key" value={quote?.key ?? ''} />
      <input type="hidden" name="units" value={units} />
      <p className="my-2 text-xs text-ledger-muted">Si el corte más reciente de la SFC es anterior a tu saldo actual, conservamos tu valor y la actualización empezará cuando haya un corte más nuevo. La SFC no informa la moneda: confírmala con tu extracto. Si haces aportes o retiros, actualiza tus participaciones aquí; la SFC no las cambia por ti.</p>
      <button type="submit" className="btn btn-primary" disabled={busy || !valid || !quote}>Confirmo clase, participaciones y moneda {linkCurrency} · Activar actualización</button>
    </> : <>
    {valid && quote && currency && <>
      <input type="hidden" name="fund_units" value={units} />
      <label className="my-2 flex items-start gap-2"><input key={quote.key + units + currency} type="checkbox" name="follow_fund" value={quote.key} />
        Confirmo la entidad, la clase, la moneda y las participaciones de mi extracto. Usar el precio de la SFC al guardar y actualizarlo automáticamente con estas participaciones. Si hago aportes o retiros, debo actualizarlas.</label>
    </>}
    <p className="my-2">Para usar solo el valor de hoy, deja la actualización desmarcada y copia el monto al formulario.</p>
    <button type="button" className="btn btn-secondary" disabled={!valid || busy} onClick={event => {
      const input = event.currentTarget.form?.elements.namedItem('current_value')
      if (input instanceof HTMLInputElement) {
        input.value = total.toFixed(6)
        input.focus()
      }
    }}>Confirmo clase y moneda · Usar valor</button>
    </>}
  </details>
}
