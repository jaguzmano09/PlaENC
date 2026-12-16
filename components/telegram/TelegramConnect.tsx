'use client'

import { useEffect, useState } from 'react'

type TelegramWebApp = {
  initData?: string
  ready?: () => void
  expand?: () => void
  close?: () => void
}

declare global {
  interface Window { Telegram?: { WebApp?: TelegramWebApp } }
}

const MESSAGES: Record<string, string> = {
  linked: 'Tu cuenta de Telegram quedó vinculada a PlaENC. Ya puedes cerrar esta ventana y volver a PlaENC.',
  expired: 'El enlace de vinculación venció. Vuelve a PlaENC y genera uno nuevo.',
  no_token: 'Este enlace no corresponde a una vinculación pendiente. Vuelve a PlaENC y ábrelo de nuevo.',
  invalid: 'No pudimos verificar tu cuenta de Telegram. Vuelve a PlaENC y genera un enlace nuevo.',
  chat_in_use: 'Esta cuenta de Telegram ya está vinculada a otra cuenta de PlaENC.',
  account_already_linked: 'Tu cuenta de PlaENC ya tiene otro chat de Telegram vinculado. Desvincúlalo primero en PlaENC.',
  unavailable: 'La vinculación con Telegram no está disponible en este momento. Inténtalo más tarde.',
  outside: 'Abre esta página desde el botón «Abrir en Telegram» en PlaENC, dentro de la app de Telegram.',
  network: 'No pudimos contactar a PlaENC. Revisa tu conexión e inténtalo de nuevo.',
}

function loadTelegramScript(): Promise<void> {
  return new Promise((resolve) => {
    if (window.Telegram?.WebApp) { resolve(); return }
    const existing = document.querySelector<HTMLScriptElement>('script[data-telegram-web-app]')
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => resolve(), { once: true })
      return
    }
    const script = document.createElement('script')
    script.src = 'https://telegram.org/js/telegram-web-app.js'
    script.async = true
    script.setAttribute('data-telegram-web-app', 'true')
    script.onload = () => resolve()
    script.onerror = () => resolve()
    document.head.appendChild(script)
  })
}

export function TelegramConnect() {
  const [state, setState] = useState<'loading' | string>('loading')
  const [canClose, setCanClose] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function run() {
      await loadTelegramScript()
      if (cancelled) return
      const webApp = window.Telegram?.WebApp
      webApp?.ready?.()
      webApp?.expand?.()
      setCanClose(typeof webApp?.close === 'function')
      let initData = webApp?.initData ?? ''
      if (!initData) {
        const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
        initData = hash.get('tgWebAppData') ?? ''
      }
      if (!initData) { setState('outside'); return }
      try {
        const response = await fetch('/api/telegram/webapp-link', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ initData }),
        })
        const result = await response.json().catch(() => null) as { ok?: boolean; status?: string } | null
        if (cancelled) return
        if (result?.ok && result.status === 'linked') setState('linked')
        else setState(result?.status && MESSAGES[result.status] ? result.status : 'network')
      } catch {
        if (!cancelled) setState('network')
      }
    }
    run()
    return () => { cancelled = true }
  }, [])

  const linked = state === 'linked'
  return <main className="mx-auto flex min-h-screen max-w-md items-center px-5 py-10">
    <section className="panel w-full p-6 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ledger-green">PlaENC · Telegram</p>
      {state === 'loading'
        ? <h1 className="mt-2 font-serif text-2xl text-ledger-text">Vinculando tu cuenta…</h1>
        : linked
          ? <h1 className="mt-2 font-serif text-2xl text-ledger-text">Cuenta vinculada</h1>
          : <h1 className="mt-2 font-serif text-2xl text-ledger-text">No se pudo vincular</h1>}
      <p role="status" className="mt-3 text-sm leading-6 text-ledger-muted">
        {state === 'loading' ? 'Estamos verificando tu cuenta de Telegram de forma segura.' : MESSAGES[state] ?? MESSAGES.network}
      </p>
      {canClose && state !== 'loading' && <button type="button" className="btn btn-primary mt-6 min-h-11 w-full sm:w-auto" onClick={() => window.Telegram?.WebApp?.close?.()}>
        Cerrar y volver a PlaENC
      </button>}
    </section>
  </main>
}
