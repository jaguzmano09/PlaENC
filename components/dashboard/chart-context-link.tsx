'use client'

import { MouseEvent } from 'react'

export default function ChartContextLink({ currency, period, className, target = 'budget' }: { currency: string; period: string; className?: string; target?: 'budget' | 'daily' }) {
  const chartId = target === 'daily' ? 'daily-movement-chart' : 'budget-spending-chart'
  const plotId = target === 'daily' ? 'daily-movement-plot' : 'budget-spending-plot'
  const href = `/?period=${period}&chartCurrency=${encodeURIComponent(currency)}#${plotId}`
  const openChart = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const chart = document.getElementById(chartId)
    if (!chart) return
    event.preventDefault()
    let parent = chart.parentElement
    while (parent) {
      if (parent instanceof HTMLDetailsElement) parent.open = true
      parent = parent.parentElement
    }
    window.dispatchEvent(new CustomEvent(target === 'daily' ? 'dashboard:select-daily-currency' : 'dashboard:select-chart-currency', { detail: currency }))
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const plot = chart.querySelector<HTMLElement>('[data-chart-plot]')
      ;(plot ?? chart).scrollIntoView({ block: 'start' })
    }))
  }
  return <a href={href} className={className} onClick={openChart}>{target === 'daily' ? 'Ver ritmo diario' : `Ver gráficos en ${currency}`}</a>
}
