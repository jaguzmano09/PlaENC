'use client'

import { MouseEvent } from 'react'

export default function ChartContextLink({ currency, period, className }: { currency: string; period: string; className?: string }) {
  const href = `/?period=${period}&chartCurrency=${encodeURIComponent(currency)}#budget-spending-chart`
  const openChart = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const chart = document.getElementById('budget-spending-chart')
    if (!chart) return
    event.preventDefault()
    let parent = chart.parentElement
    while (parent) {
      if (parent instanceof HTMLDetailsElement) parent.open = true
      parent = parent.parentElement
    }
    window.dispatchEvent(new CustomEvent('dashboard:select-chart-currency', { detail: currency }))
    requestAnimationFrame(() => chart.scrollIntoView({ block: 'start' }))
  }
  return <a href={href} className={className} onClick={openChart}>Ver gráficos en {currency}</a>
}
