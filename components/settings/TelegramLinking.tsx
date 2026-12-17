'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { startTelegramLink, unlinkTelegram } from '@/lib/actions/telegram-linking'
import { TELEGRAM_CONSENT_VERSION } from '@/lib/telegram/constants'

const STATUS_MESSAGES: Record<string, { tone: 'ok' | 'warn'; text: string }> = {
  linked: { tone: 'ok', text: 'Telegram quedó vinculado a PlaENC. Ya puedes preparar un gasto desde el chat.' },
  expired: { tone: 'warn', text: 'La autorización venció antes de completarse. Acepta el aviso y vuelve a intentarlo.' },
  invalid: { tone: 'warn', text: 'Telegram no pudo verificar la autorización. Inténtalo de nuevo.' },
  chat_in_use: { tone: 'warn', text: 'Esa cuenta de Telegram ya está vinculada a otra cuenta de PlaENC.' },
  consent: { tone: 'warn', text: 'No encontramos una autorización vigente. Acepta el aviso de privacidad y vuelve a intentarlo.' },
  session: { tone: 'warn', text: 'Tu sesión de PlaENC expiró. Inicia sesión de nuevo y repite la vinculación.' },
  unavailable: { tone: 'warn', text: 'La vinculación con Telegram no está disponible en este momento. Inténtalo más tarde.' },
}

function TelegramLoginButton({ botUsername, loginUrl }: { botUsername: string; loginUrl: string }) {
  const container = useRef<HTMLDivElement>(null)
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const node = container.current
    if (!node) return
    setFailed(false)
    node.innerHTML = ''
    const script = document.createElement('script')
    script.src = 'https://telegram.org/js/telegram-widget.js?22'
    script.async = true
    script.setAttribute('data-telegram-login', botUsername)
    script.setAttribute('data-size', 'large')
    script.setAttribute('data-userpic', 'false')
    script.setAttribute('data-radius', '8')
    script.setAttribute('data-auth-url', loginUrl)
    node.appendChild(script)
    const timer = window.setTimeout(() => {
      if (!node.querySelector('iframe')) setFailed(true)
    }, 8000)
    return () => { window.clearTimeout(timer); node.innerHTML = '' }
  }, [botUsername, loginUrl, attempt])

  return <div>
    <div ref={container} className="min-h-11" />
    {failed && <div role="alert" className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
      <p>No pudimos cargar el botón de Telegram. Comprueba tu conexión y vuelve a intentarlo.</p>
      <button type="button" className="btn btn-secondary mt-2 min-h-11 w-full sm:w-auto" onClick={() => setAttempt((value) => value + 1)}>Reintentar</button>
    </div>}
  </div>
}

export function TelegramLinking({ linkedAt, configured, linkingEnabled, captureEnabled, consentVersion, botUsername, loginUrl }: {
  linkedAt: string | null
  configured: boolean
  linkingEnabled: boolean
  captureEnabled: boolean
  consentVersion: string | null
  botUsername: string | null
  loginUrl: string | null
}) {
  const router = useRouter()
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [appLink, setAppLink] = useState<{ url: string; expiresAt: string } | null>(null)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null)

  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get('telegram')
    if (!status) return
    const mapped = STATUS_MESSAGES[status]
    if (mapped) setNotice(mapped)
    window.history.replaceState({}, '', window.location.pathname)
    if (status === 'linked') router.refresh()
  }, [router])

  // When the member returns from Telegram, refresh the connection state automatically.
  useEffect(() => {
    if (!appLink) return
    const refresh = () => router.refresh()
    const onVisibility = () => { if (document.visibilityState === 'visible') refresh() }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onVisibility)
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', onVisibility) }
  }, [appLink, router])

  const widgetAvailable = configured && linkingEnabled && Boolean(botUsername) && Boolean(loginUrl)

  async function createLink() {
    if (!accepted || busy) return
    setBusy(true); setMessage('')
    const result = await startTelegramLink(TELEGRAM_CONSENT_VERSION)
    setBusy(false)
    if (!result.ok) { setMessage(result.message); return }
    setAppLink({ url: result.appUrl, expiresAt: result.expiresAt })
    setNotice(null)
  }

  async function disconnect() {
    if (busy) return
    setBusy(true); setMessage('')
    const result = await unlinkTelegram()
    setBusy(false); setMessage(result.message)
    if (result.ok) { setAppLink(null); window.location.reload() }
  }

  const consentCurrent = consentVersion === TELEGRAM_CONSENT_VERSION
  const statusText = linkedAt
    ? consentCurrent
      ? captureEnabled
        ? 'Chat vinculado. Puedes preparar un gasto y confirmarlo desde Telegram.'
        : 'Chat vinculado. El registro de gastos está pausado.'
      : 'Tu autorización de privacidad necesita renovarse. Desvincula y vuelve a vincular para continuar.'
    : configured && linkingEnabled
      ? 'Aún no hay un chat vinculado a esta cuenta.'
      : 'Telegram todavía no está habilitado para vincular cuentas.'

  return <div className="rounded-2xl border border-black/10 bg-white">
    <div className="flex items-start justify-between gap-3 border-b border-black/5 px-4 py-3">
      <div>
        <h3 className="text-sm font-semibold text-ledger-text">{linkedAt ? 'Tu conexión' : 'Vincular una cuenta'}</h3>
        <p className="mt-1 text-xs leading-5 text-ledger-muted">{statusText}</p>
      </div>
      <span className={linkedAt
        ? 'shrink-0 rounded-full bg-ledger-green/10 px-2.5 py-1 text-xs font-medium text-ledger-green'
        : 'shrink-0 rounded-full border border-ledger-line px-2.5 py-1 text-xs text-ledger-muted'}>
        {linkedAt ? 'Vinculado' : 'Sin vincular'}
      </span>
    </div>

    <div className="space-y-4 bg-black/[0.015] p-3">
      {!linkedAt && widgetAvailable && <div className="rounded-lg border border-ledger-line bg-white px-4 py-3 text-sm leading-6 text-ledger-muted">
        <p className="font-medium text-ledger-text">Cómo conectar</p>
        <ol className="mt-2 list-inside list-decimal space-y-1">
          <li>Acepta el aviso de privacidad.</li>
          <li>Pulsa «Continuar con Telegram» y luego «Abrir en Telegram» para autorizar tu cuenta.</li>
          <li>Telegram verifica tu identidad y te devuelve a PlaENC con la cuenta vinculada.</li>
          <li>Después podrás enviar el monto y la descripción; el movimiento solo se registra cuando confirmas. Para ingresos se pedirá una autorización adicional en el chat.</li>
        </ol>
        <p className="mt-3">Los mensajes a bots de Telegram no tienen cifrado de extremo a extremo. No envíes contraseñas, códigos ni datos de tarjetas.</p>
      </div>}
      {notice && <p role="status" className={notice.tone === 'ok'
        ? 'rounded-lg border border-ledger-green/30 bg-white px-4 py-3 text-sm leading-6 text-ledger-text'
        : 'rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900'}>
        {notice.text}
      </p>}
      {linkedAt ? <>
        <p className="rounded-lg border border-ledger-line bg-white px-4 py-3 text-sm leading-6 text-ledger-muted">
          Envía monto y descripción. El bot te pedirá elegir el destino y confirmar antes de registrar. Para habilitar ingresos te solicitará una autorización adicional en el chat. Los movimientos confirmados permanecen en PlaENC aunque desvincules el chat.
        </p>
        <div className="flex flex-wrap gap-2">
          {botUsername && <a className="btn btn-primary min-h-11 w-full sm:w-auto" href={`https://t.me/${botUsername}`} target="_blank" rel="noopener noreferrer">
            Abrir chat del bot
          </a>}
          <button type="button" className="btn btn-secondary min-h-11 w-full sm:w-auto" onClick={disconnect} disabled={busy}>
            {busy ? 'Desvinculando…' : 'Desvincular Telegram'}
          </button>
        </div>
      </> : widgetAvailable ? <>
        <label className="flex items-start gap-3 text-sm leading-6 text-ledger-text">
          <input type="checkbox" className="mt-1" checked={accepted} onChange={(event) => { setAccepted(event.target.checked); if (!event.target.checked) setAppLink(null) }} disabled={Boolean(appLink)} />
          <span>He leído la <a href="/privacidad" target="_blank" rel="noreferrer" className="font-medium text-ledger-green underline">política de privacidad</a> y autorizo el tratamiento del texto que envíe al bot para preparar el registro de gastos.</span>
        </label>
        {!appLink
          ? <button type="button" className="btn btn-primary min-h-11 w-full sm:w-auto" onClick={createLink} disabled={!accepted || busy}>
            {busy ? 'Preparando autorización…' : 'Continuar con Telegram'}
          </button>
          : <div className="rounded-lg border border-ledger-green/30 bg-white px-4 py-3">
            <p className="text-sm font-medium text-ledger-text">Paso final · Autoriza la vinculación con tu cuenta de Telegram.</p>
            <p className="mt-1 text-xs leading-5 text-ledger-muted">Al pulsar «Abrir en Telegram» se abre una ventana segura de PlaENC dentro de Telegram. Tu cuenta se verifica automáticamente y no tienes que escribir códigos.</p>
            <a className="btn btn-primary mt-3 min-h-11 w-full sm:w-auto" href={appLink.url} target="_blank" rel="noopener noreferrer">Abrir en Telegram</a>
            <p className="mt-2 text-xs leading-5 text-ledger-muted">Esta autorización es válida hasta las {new Date(appLink.expiresAt).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}. Si vence, vuelve a aceptar el aviso.</p>
            {botUsername && loginUrl && <details className="mt-4 rounded-lg border border-ledger-line bg-ledger-paper/60 px-3 py-3">
              <summary className="cursor-pointer text-sm font-medium text-ledger-text">¿Prefieres usar el inicio de sesión de Telegram?</summary>
              <p className="mt-2 text-xs leading-5 text-ledger-muted">Telegram te pedirá tu número y enviará un código de inicio de sesión al chat oficial «Telegram» (con check azul) o por SMS. Introdúcelo en la ventana de Telegram para completar la vinculación.</p>
              <div className="mt-3">
                <TelegramLoginButton botUsername={botUsername} loginUrl={loginUrl} />
              </div>
            </details>}
            <button type="button" className="btn btn-secondary mt-3 min-h-11 w-full sm:w-auto" onClick={() => router.refresh()}>Comprobar conexión</button>
          </div>}
      </> : <p className="rounded-lg border border-dashed border-black/10 bg-white px-4 py-3 text-sm leading-6 text-ledger-muted">
        La vinculación aún no está disponible para esta cuenta. Vuelve a intentarlo más tarde.
      </p>}
      {message && <p role="status" className="rounded-lg border border-ledger-line bg-white px-4 py-3 text-sm leading-6 text-ledger-text">{message}</p>}
    </div>
  </div>
}
