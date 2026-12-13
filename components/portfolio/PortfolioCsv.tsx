'use client'

import { useState } from 'react'
import { useFormStatus } from 'react-dom'
import { header, parsePositions } from '@/lib/portfolio/csv'
import { importPositions } from '@/lib/actions/portfolio'

function Submit() {
  const { pending } = useFormStatus()
  return <button className="btn btn-primary" disabled={pending}>{pending ? 'Importando…' : 'Confirmar importación'}</button>
}

export function PortfolioCsv() {
  const [csv, setCsv] = useState('')
  const [error, setError] = useState('')
  const rows = csv ? parsePositions(csv) : []
  return <details className="mt-4 rounded-xl border border-ledger-line p-4 text-sm">
    <summary className="cursor-pointer font-semibold">Importar posiciones de otros brokers desde CSV</summary>
    <p className="my-3">Usa la plantilla de PlaENC con hasta 100 filas. Separa columnas con punto y coma y usa punto decimal. Cambia los ejemplos y elimina las filas sobrantes. Tipos disponibles: stock, etf, fund, crypto, cash, fixed_income, real_estate y other.</p>
    <p>Para fund deja unidades en blanco y escribe el aporte en costo_unitario y la fecha en formato AAAA-MM-DD. Valor total y símbolo son opcionales.</p>
    <a className="my-3 block underline" download="plaenc.csv" href={'data:text/csv;charset=utf-8,' + encodeURIComponent(header + '\nEjemplo;Acción;stock;ABC;USD;2;10;24;\nEjemplo;Fondo;fund;;COP;;50000;;2026-01-01')}>Descargar plantilla CSV</a>
    <label>Seleccionar archivo<input className="block max-w-full py-2" type="file" accept=".csv" onChange={async event => {
      const input = event.currentTarget
      const file = input.files?.[0]
      setCsv('')
      setError('')
      if (!file) return
      if (file.size > 50000) return setError('El archivo supera los 50 KB.')
      try {
        const content = await file.text()
        if (input.files?.[0] !== file) return
        parsePositions(content)
        setCsv(content)
      } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo leer el archivo.') }
    }} /></label>
    {error && <p role="alert">{error}</p>}
    {csv && <form action={importPositions}>
      <input type="hidden" name="csv" value={csv} />
      <p role="status">Revisa las {rows.length} posiciones. Evita repetir las que ya importaste mediante conexión automática.</p>
      <ul className="my-3 max-h-64 divide-y overflow-auto">{rows.map((row,i) => <li className="break-words py-2" key={i}>{row.broker_name} · {row.asset_name} · {row.currency_code} · Invertido {row.quantity * row.cost_basis} · Valor {row.current_value ?? 'sin informar'}</li>)}</ul>
      <Submit />
    </form>}
  </details>
}
