'use client'

import { useState } from 'react'
import { startTelegramLink, unlinkTelegram } from '@/lib/actions/telegram-linking'
import { TELEGRAM_CONSENT_VERSION } from '@/lib/telegram/constants'

export function TelegramLinking({ linkedAt, configured, linkingEnabled, captureEnabled, consentVersion }: {
  linkedAt: string | null
  configured: boolean
  linkingEnabled: boolean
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

  const consentCurrent = consentVersion === TELEGRAM_CONSENT_VERSION
  const statusText = linkedAt
    ? consentCurrent
      ? captureEnabled
        ? 'El registro está disponible para este chat.'
        : 'La conexión está guardada. El registro todavía no está habilitado.'
      : 'Tu autorización de privacidad necesita renovarse. Desvincula y vuelve a vincular para continuar.'
    : configured && linkingEnabled
      ? 'Vincula tu cuenta para preparar gastos desde el chat.'
      : 'Telegram todavía no está habilitado para vincular cuentas.'

  return <div className="rounded-2xl border border-black/10 bg-white">
    <div className="flex items-start justify-between gap-3 border-b border-black/5 px-4 py-3">
      <div>
        <h3 className="text-sm font-semibold text-ledger-text">Conexión con el bot</h3>
        <p className="mt-1 text-xs leading-5 text-ledger-muted">{statusText}</p>
      </div>
      <span className={linkedAt
        ? 'shrink-0 rounded-full bg-ledger-green/10 px-2.5 py-1 text-xs font-medium text-ledger-green'
        : 'shrink-0 rounded-full border border-ledger-line px-2.5 py-1 text-xs text-ledger-muted'}>
        {linkedAt ? 'Vinculado' : 'Sin vincular'}
      </span>
    </div>

    <div className="space-y-4 bg-black/[0.015] p-3">
      {linkedAt ? <>
        <p className="rounded-lg border border-ledger-line bg-white px-4 py-3 text-sm leading-6 text-ledger-muted">
          Los gastos ya confirmados permanecen en PlaENC aunque desvincules el chat.
        </p>
        <button type="button" className="btn btn-secondary min-h-11 w-full sm:w-auto" onClick={disconnect} disabled={busy}>
          {busy ? 'Desvinculando…' : 'Desvincular Telegram'}
        </button>
      </> : configured && linkingEnabled ? <>
        <p className="rounded-lg border border-ledger-line bg-white px-4 py-3 text-sm leading-6 text-ledger-muted">
          Telegram no cifra de extremo a extremo los mensajes enviados a bots. PlaENC solo guarda el gasto cuando confirmas el resumen y no procesa mensajes de chats sin vincular.
        </p>
        <label className="flex items-start gap-3 text-sm leading-6 text-ledger-text">
          <input type="checkbox" className="mt-1" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
          <span>He leído la <a href="/privacidad" target="_blank" rel="noreferrer" className="font-medium text-ledger-green underline">política de privacidad</a> y autorizo el tratamiento del texto que envíe al bot para preparar el registro de gastos.</span>
        </label>
        <button type="button" className="btn btn-primary min-h-11 w-full sm:w-auto" onClick={createLink} disabled={!accepted || busy}>
          {busy ? 'Preparando enlace…' : 'Vincular Telegram'}
        </button>
        {link && <div className="rounded-lg border border-ledger-green/30 bg-white px-4 py-3">
          <p className="text-sm font-medium text-ledger-text">Abre el bot y toca «Iniciar» antes de las {new Date(link.expiresAt).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}.</p>
          <a className="btn btn-primary mt-3 min-h-11 w-full sm:w-auto" href={link.url} target="_blank" rel="noreferrer">Abrir PlaENC en Telegram</a>
          <p className="mt-2 break-all text-xs text-ledger-muted">Código temporal: <span className="font-mono tabular-nums text-ledger-text">{link.code}</span></p>
        </div>}
      </> : <p className="rounded-lg border border-dashed border-black/10 bg-white px-4 py-3 text-sm leading-6 text-ledger-muted">
        La vinculación estará disponible cuando PlaENC complete la revisión de privacidad y habilite Telegram.
      </p>}
      {message && <p role="status" className="rounded-lg border border-ledger-line bg-white px-4 py-3 text-sm leading-6 text-ledger-text">{message}</p>}
    </div>
  </div>
}
