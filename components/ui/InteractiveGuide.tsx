'use client'

import { useEffect, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { useGuideUser } from './GuideUserContext'

const targets: Record<string, string[]> = {
  '/cuentas': ['#crear-cuenta', '#crear-cuenta'],
  '/transacciones/nueva': ['#transaction-description', '#transaction-account', '#transaction-amount'],
  '/pagos-recurrentes': ['input[name="name"]', 'select[name="expected_amount_kind"]'],
  '/mercado': ['#nueva-lista', '#nueva-lista'],
  '/inversiones': ['#portfolio-total-heading', '#manual-heading'],
  '/reglas': ['main h2', 'main details'],
  '/revision': ['main h2', 'main'],
  '/correo': ['main', 'main'],
}

export function InteractiveGuide({ steps }: { steps: string[] }) {
  const pathname = usePathname()
  const params = useSearchParams()
  const user = useGuideUser()
  const [step, setStep] = useState<number | null>(null)
  const [savedStep, setSavedStep] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [minimized, setMinimized] = useState(false)

  useEffect(() => {
    let saved = 0
    try { saved = Number(sessionStorage.getItem(`plaenc:guide:${pathname}`) ?? 0) } catch { /* Guide remains available without browser storage. */ }
    saved = Number.isInteger(saved) && saved >= 0 && saved < steps.length ? saved : 0
    setSavedStep(saved)
    setStep(params.get('guide') === '1' ? saved : null)
  }, [pathname, params, steps.length])

  useEffect(() => {
    if (!user?.userId) return
    const key = `plaenc:guide-visited:${user.userId}:${pathname}`
    try {
      const newUserKey = `plaenc:guide-new-user:${user.userId}`
      if (user.isNew) localStorage.setItem(newUserKey, '1')
      const firstVisit = localStorage.getItem(key) === null
      setExpanded(localStorage.getItem(newUserKey) === '1' && firstVisit)
      localStorage.setItem(key, '1')
    } catch {
      setExpanded(user.isNew)
    }
  }, [pathname, user?.userId, user?.isNew])

  useEffect(() => {
    if (step === null) return
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setStep(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [step])

  function changeStep(value: number | null, finished = false) {
    const next = finished ? 0 : value ?? step ?? 0
    try { sessionStorage.setItem(`plaenc:guide:${pathname}`, String(next)) } catch { /* The guide still works during this visit. */ }
    setSavedStep(next)
    setStep(value)
  }

  function showTarget(index: number) {
    const selector = targets[pathname]?.[index]
    const target = selector ? document.querySelector<HTMLElement>(selector) : null
    if (!target) return
    if (target instanceof HTMLDetailsElement) target.open = true
    setMinimized(true)
    target.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' })
    if (target.matches('input, select, textarea, button, a')) target.focus({ preventScroll: true })
  }

  return <div className="my-2 text-sm">
    <details open={expanded} onToggle={event => setExpanded(event.currentTarget.open)} className="rounded-xl border border-ledger-line bg-ledger-paper/80 px-4 text-ledger-text">
      <summary className="cursor-pointer py-3 font-semibold text-ledger-green">¿Cómo se usa?</summary>
      <ol className="list-decimal space-y-2 pl-5 leading-6 marker:font-semibold marker:text-ledger-green">{steps.map(text => <li key={text}>{text}</li>)}</ol>
      <button type="button" onClick={() => changeStep(savedStep)} className="btn btn-secondary my-3">{savedStep ? 'Continuar guía paso a paso' : 'Iniciar guía paso a paso'}</button>
    </details>
    {step !== null && minimized && <button type="button" onClick={() => setMinimized(false)} className="btn btn-primary fixed right-3 top-24 z-40 shadow-lg">Continuar guía · {step + 1}/{steps.length}</button>}
    {step !== null && !minimized && <section aria-label="Guía paso a paso" className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-xl rounded-2xl border border-ledger-green/30 bg-ledger-paper p-4 text-ledger-text shadow-xl sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-96">
      <div className="flex items-center justify-between gap-3"><p className="font-semibold text-ledger-green">Guía · {step + 1} de {steps.length}</p><button type="button" onClick={() => changeStep(null)} className="rounded px-2 py-1 underline" aria-label="Cerrar guía">Cerrar</button></div>
      <p aria-live="polite" className="mt-2 leading-6">{steps[step]}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {targets[pathname]?.[step] && <button type="button" className="btn btn-secondary" onClick={() => showTarget(step)}>Mostrar dónde</button>}
        {step > 0 && <button type="button" className="btn btn-secondary" onClick={() => changeStep(step - 1)}>Anterior</button>}
        <button type="button" className="btn btn-primary" onClick={() => step + 1 < steps.length ? changeStep(step + 1) : changeStep(null, true)}>{step + 1 < steps.length ? 'Siguiente' : 'Terminar'}</button>
      </div>
    </section>}
  </div>
}
