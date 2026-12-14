'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { startWhatsAppLink, unlinkWhatsApp, type WhatsAppLinkActionResult } from '@/lib/actions/whatsapp-linking'

type Props = {
  linkedAt: string | null
  statusAvailable: boolean
  setupReady: boolean
  businessNumber: string | null
}

export function WhatsAppLinking({ linkedAt, statusAvailable, setupReady, businessNumber }: Props) {
  const router = useRouter()
  const [result, setResult] = useState<WhatsAppLinkActionResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [unlinking, setUnlinking] = useState(false)
  const [message, setMessage] = useState('')

  async function createCode() {
    setBusy(true)
    setMessage('')
    const next = await startWhatsAppLink()
    setResult(next)
    if (!next.ok) setMessage(next.message)
    setBusy(false)
  }

  async function disconnect() {
    setBusy(true)
    const outcome = await unlinkWhatsApp()
    setMessage(outcome.message)
    setUnlinking(false)
    setResult(null)
    setBusy(false)
    if (outcome.ok) router.refresh()
  }

  const expiryLabel = result?.ok
    ? new Intl.DateTimeFormat('es-CO', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Bogota' }).format(new Date(result.expiresAt))
    : ''

  return (
    <section aria-labelledby="whatsapp-linking-title" className="panel mt-7 p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h2 id="whatsapp-linking-title" className="font-serif text-2xl text-ledger-text">Registra gastos desde WhatsApp</h2>
          <p className="mt-2 text-sm leading-6 text-ledger-muted">Vincula tu número de forma privada. El flujo para registrar y confirmar gastos se habilitará cuando termine su validación.</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${!statusAvailable ? 'bg-amber-700/10 text-amber-900' : linkedAt ? 'bg-ledger-green/10 text-ledger-green' : 'bg-ledger-line/50 text-ledger-muted'}`}>
          {!statusAvailable ? 'Estado no disponible' : linkedAt ? 'Número vinculado' : 'Sin vincular'}
        </span>
      </div>

      {!statusAvailable ? (
        <div className="mt-6 rounded-xl border border-amber-700/20 bg-amber-50/60 p-4" role="alert">
          <p className="text-sm leading-6 text-ledger-text">No pudimos consultar el estado del número. No generes otro código todavía; actualiza esta página en un momento.</p>
        </div>
      ) : linkedAt ? (
        <div className="mt-6 border-t border-ledger-line pt-5">
          <p className="text-sm text-ledger-text">Conectado el {new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeZone: 'America/Bogota' }).format(new Date(linkedAt))}.</p>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-ledger-muted">Aún no se registran movimientos desde WhatsApp. Puedes desvincular el número cuando quieras; al hacerlo se borran los borradores pendientes.</p>
          {unlinking ? (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <p className="w-full text-sm text-ledger-text">¿Desvincular este número y borrar su estado pendiente?</p>
              <button type="button" disabled={busy} onClick={disconnect} className="btn btn-danger min-h-11">Sí, desvincular</button>
              <button type="button" disabled={busy} onClick={() => setUnlinking(false)} className="btn btn-secondary min-h-11">Conservar conexión</button>
            </div>
          ) : (
            <button type="button" onClick={() => { setMessage(''); setUnlinking(true) }} className="mt-4 min-h-11 rounded-lg px-3 text-sm font-semibold text-ledger-muted underline decoration-ledger-line underline-offset-4 hover:text-ledger-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-ledger-green">
              Desvincular número
            </button>
          )}
        </div>
      ) : setupReady ? (
        <div className="mt-6 border-t border-ledger-line pt-5">
          <p className="max-w-2xl text-sm leading-6 text-ledger-muted">PlaENC no guarda el número en claro: conserva una huella protegida para reconocer tus mensajes. El código de vinculación vence en 10 minutos y solo puede usarse una vez.</p>
          <button type="button" disabled={busy} onClick={createCode} className="btn btn-primary mt-4 min-h-11">
            {busy ? 'Preparando código…' : 'Crear código de vinculación'}
          </button>
          {result?.ok && (
            <div className="mt-5 rounded-2xl border border-ledger-line bg-white/60 p-4 sm:p-5" aria-live="polite">
              <p className="text-sm font-semibold text-ledger-text">Envía este mensaje desde el número que quieres vincular</p>
              <p className="mt-3 break-all rounded-lg bg-ledger-paper/70 px-3 py-3 font-mono text-lg tracking-[0.16em] text-ledger-green" aria-label={`Código de vinculación ${result.code}`}>
                VINCULAR {result.code}
              </p>
              <p className="mt-2 text-xs leading-5 text-ledger-muted">Vence el {expiryLabel} (hora de Colombia). No compartas el código con nadie.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <a href={result.waLink} target="_blank" rel="noreferrer" className="btn btn-primary min-h-11">Abrir WhatsApp con el mensaje</a>
                <button type="button" onClick={() => router.refresh()} className="btn btn-secondary min-h-11">Ya lo envié · revisar conexión</button>
              </div>
              <p className="mt-3 text-xs leading-5 text-ledger-muted">WhatsApp abrirá el texto listo; debes enviarlo. Después vuelve aquí y revisa el estado. PlaENC no enviará mensajes de gastos hasta completar la siguiente etapa.</p>
              {businessNumber && <p className="mt-2 text-xs text-ledger-muted">Número oficial de PlaENC: +{businessNumber}</p>}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-6 rounded-xl border border-ledger-line bg-white/45 p-4" role="status">
          <p className="text-sm font-semibold text-ledger-text">La conexión aún no está disponible</p>
          <p className="mt-1 text-sm leading-6 text-ledger-muted">Falta configurar y verificar el canal oficial de WhatsApp. Puedes volver a esta sección cuando esté habilitado.</p>
        </div>
      )}

      {message && <p role="status" className="mt-4 text-sm leading-6 text-ledger-text">{message}</p>}
    </section>
  )
}
