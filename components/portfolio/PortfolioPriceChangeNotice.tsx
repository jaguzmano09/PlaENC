'use client'

import { useState } from 'react'

export type PortfolioPriceChange = { id: string; assetName: string; ticker: string | null; brokerName: string; currencyCode: string; changePct: number; comparedAt: string | null; sourceLabel: string }

export function PortfolioPriceChangeNotice({ changes }: { changes: PortfolioPriceChange[] }) {
  const [threshold, setThreshold] = useState(3)
  const relevantChanges = changes.filter(item => Math.abs(item.changePct) >= threshold - 1e-10)
    .sort((a,b) => Math.abs(b.changePct) - Math.abs(a.changePct))
  return <section aria-labelledby="portfolio-movements-heading" className="rounded-2xl border border-amber-800/20 bg-gradient-to-r from-amber-100/70 to-transparent px-5 py-4 [overflow-wrap:anywhere]">
    <h2 id="portfolio-movements-heading" className="font-serif text-xl text-ledger-text">Alertas de variación</h2>
    <label className="mt-2 flex flex-wrap items-center gap-2 text-sm">Mostrar cambios desde
      <select className="input" value={threshold} onChange={event => setThreshold(Number(event.target.value))}>
        {[1, 3, 5, 10].map(value => <option key={value} value={value}>±{value} %</option>)}
      </select>
    </label>
    <p className="mt-1 text-sm">{!changes.length ? 'Aún no hay dos precios comparables para una misma acción o ETF.' : !relevantChanges.length ? 'Ningún precio comparable alcanzó el umbral.' : 'Mayores cambios desde el precio anterior, ordenados por magnitud.'}</p>
    <details className="mt-2 text-sm"><summary className="cursor-pointer text-ledger-green">Cómo se calculan</summary>Comparamos el precio por unidad con el registro anterior de cada broker o con tu valoración manual anterior. El intervalo puede variar. Este cambio no mide tu rentabilidad.</details>
    <ul className="mt-3 grid gap-2 empty:hidden sm:grid-cols-2">{relevantChanges.map((item) => <li key={item.id} className="rounded-xl border border-ledger-line bg-ledger-canvas/60 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3"><p className="font-semibold text-ledger-text">{item.ticker ?? item.assetName}</p><p className={item.changePct < 0 ? 'font-semibold text-red-800' : 'font-semibold text-ledger-green'}>{item.changePct > 0 ? '+' : ''}{item.changePct.toLocaleString('es-CO', { maximumFractionDigits: 2 })}%</p></div>
      <p className="text-sm text-ledger-muted">{item.assetName} · {item.brokerName} · {item.currencyCode}</p>
      <p className="text-xs text-ledger-muted">{item.sourceLabel}{item.comparedAt ? ` · comparado desde ${new Date(item.comparedAt).toLocaleString('es-CO', { timeZone: 'America/Bogota' })}` : ''}</p>
    </li>)}</ul>
  </section>
}
