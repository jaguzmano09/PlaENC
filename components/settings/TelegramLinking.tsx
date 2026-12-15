'use client'

import { useState } from 'react'
import { startTelegramLink, unlinkTelegram } from '@/lib/actions/telegram-linking'
import { TELEGRAM_CONSENT_VERSION } from '@/lib/telegram/constants'

export function TelegramLinking({ linkedAt, configured, captureEnabled, consentVersion }: {
  linkedAt: string | null
  configured: boolean
  captureEnabled: boolean
  consentVersion: string | null
}) {
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [link, setLink] = useState<{ url: string; code: string; expiresAt: string } | null>(null)

  async function createLink() {
    if (!accepted || busy) return
    setBusy(true); setMessage('')
    const result = await startTelegramLink(TELEGRAM_CONSENT_VERSION)
    setBusy(false)
    if (!result.ok) { setMessage(result.message); return }
    setLink({ url: result.botLink, code: result.code, expiresAt: result.expiresAt })
  }

  async function disconnect() {
    if (busy) return
    setBusy(true); setMessage('')
    const result = await unlinkTelegram()
    setBusy(false); setMessage(result.message)
    if (result.ok) { setLink(null); window.location.reload() }
  }

  const currentConsent = consentVersion === TELEGRAM_CONSENT_VERSION
  return <section aria-labelledby="telegram-linking-title" className="panel mt-7 p-6 sm:p-8">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id="telegram-linking-title" className="font-serif text-2xl text-ledger-text">Registra gastos desde Telegram</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ledger-muted">Envía el monto y la descripción, elige una cuenta y confirma el resumen antes de guardar el gasto.</p>
      </div>
      <span className="rounded-full border border-ledger-line px-3 py-1 text-sm text-ledger-muted">{linkedAt ? 'Vinculado' : 'Opcional'}</span>
    </div>
    <div className="mt-5 rounded-xl border border-ledger-line bg-white/50 p-4 text-sm leading-6 text-ledger-muted">
      Telegram procesa los mensajes enviados a bots en sus chats en la nube; no tienen cifrado de extremo a extremo. PlaENC solo guarda el gasto cuando confirmas el resumen. Puedes desvincular la cuenta aquí; los gastos ya confirmados permanecen en PlaENC.
    </div>
    {linkedAt ? <div className="mt-5 flex flex-wrap items-center gap-3">
      <p className="text-sm text-ledger-muted">{captureEnabled && currentConsent ? 'El registro está disponible para esta conexión.' : 'La conexión está guardada, pero el registro todavía no está habilitado.'}</p>
      <button type="button" className="btn btn-secondary min-h-11" onClick={disconnect} disabled={busy}>{busy ? 'Desvinculando…' : 'Desvincular Telegram'}</button>
    </div> : configured ? <>
      <label className="mt-5 flex items-start gap-3 text-sm leading-6 text-ledger-text">
        <input type="checkbox" className="mt-1" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
        <span>He leído la <a href="/privacidad" target="_blank" rel="noreferrer" className="font-medium text-ledger-green underline">política de privacidad</a> y autorizo el tratamiento del texto que envíe al bot para preparar el registro de gastos.</span>
      </label>
      <button type="button" className="btn btn-primary mt-4 min-h-11" onClick={createLink} disabled={!accepted || busy}>{busy ? 'Preparando enlace…' : 'Vincular Telegram'}</button>
      {link && <div className="mt-4 rounded-xl border border-ledger-line bg-white/60 p-4">
        <p className="text-sm font-medium text-ledger-text">Abre el bot y toca «Iniciar» en los próximos 10 minutos.</p>
        <a className="btn btn-primary mt-3 min-h-11" href={link.url} target="_blank" rel="noreferrer">Abrir PlaENC en Telegram</a>
        <p className="mt-2 break-all text-xs text-ledger-muted">Código temporal: {link.code} · Vence {new Date(link.expiresAt).toLocaleTimeString('es-CO')}</p>
      </div>}
    </> : <p className="mt-4 text-sm text-ledger-muted">Falta configurar el bot de Telegram en PlaENC. La vinculación estará disponible cuando termine esa configuración.</p>}
    {message && <p role="status" className="mt-4 text-sm text-ledger-text">{message}</p>}
  </section>
}
