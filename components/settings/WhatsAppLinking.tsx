'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { acceptWhatsAppCaptureConsent, startWhatsAppLink, unlinkWhatsApp, type WhatsAppLinkActionResult } from '@/lib/actions/whatsapp-linking'
import { WHATSAPP_CONSENT_VERSION } from '@/lib/whatsapp/constants'

type Props = {
  linkedAt: string | null
  statusAvailable: boolean
  setupReady: boolean
  captureReady: boolean
  businessNumber: string | null
  consentedAt: string | null
  consentVersion: string | null
}

export function WhatsAppLinking({ linkedAt, statusAvailable, setupReady, captureReady, businessNumber, consentedAt, consentVersion }: Props) {
  const router = useRouter()
  const [result, setResult] = useState<WhatsAppLinkActionResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [unlinking, setUnlinking] = useState(false)
  const [message, setMessage] = useState('')
  const [consentChecked, setConsentChecked] = useState(false)
  const [consentBusy, setConsentBusy] = useState(false)
  const hasCurrentConsent = consentVersion === WHATSAPP_CONSENT_VERSION

  async function createCode() {
    if (!consentChecked) return
    setBusy(true)
    setMessage('')
    const next = await startWhatsAppLink(WHATSAPP_CONSENT_VERSION)
    setResult(next)
    if (!next.ok) setMessage(next.message)
    setBusy(false)
  }

  async function acceptConsentForExistingLink() {
    if (!consentChecked) return
    setConsentBusy(true)
    setMessage('')
    const outcome = await acceptWhatsAppCaptureConsent(WHATSAPP_CONSENT_VERSION)
    setMessage(outcome.message)
    setConsentBusy(false)
    if (outcome.ok) router.refresh()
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
          <p className="mt-2 text-sm leading-6 text-ledger-muted">Envía un gasto en texto, revisa la cuenta y el bolsillo, y confirma antes de registrarlo. El canal solo estará disponible cuando su configuración y validaciones estén completas.</p>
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
          {businessNumber && <p className="mt-1 text-sm text-ledger-muted">Número oficial de PlaENC: +{businessNumber}</p>}
          {!hasCurrentConsent ? (
            <div className="mt-4 max-w-3xl rounded-xl border border-ledger-line bg-white/45 p-4">
              <p className="text-sm leading-6 text-ledger-text">Antes de usar el registro de gastos, revisa y acepta cómo se procesan los mensajes. Al continuar, autorizas a PlaENC a recibir el texto y preparar un borrador; WhatsApp/Meta transporta los mensajes bajo sus propios términos. Solo se crea una transacción cuando confirmas el resumen en el chat.</p>
              <ConsentCheckbox checked={consentChecked} onChange={setConsentChecked} />
              <button type="button" disabled={!consentChecked || consentBusy} onClick={acceptConsentForExistingLink} className="btn btn-primary mt-4 min-h-11">
                {consentBusy ? 'Guardando…' : 'Aceptar y habilitar el registro'}
              </button>
            </div>
          ) : (
            <p className="mt-2 max-w-2xl text-sm leading-6 text-ledger-muted">
              {captureReady ? 'El canal está configurado. Envía un gasto al número oficial y confirma el resumen antes de guardarlo.' : 'El canal aún no está habilitado para procesar gastos. Puedes desvincular el número cuando quieras; al hacerlo se borran los borradores pendientes.'}
              {consentedAt ? ` Aceptaste el aviso el ${new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeZone: 'America/Bogota' }).format(new Date(consentedAt))}.` : ''}
            </p>
          )}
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
          <p className="max-w-2xl text-sm leading-6 text-ledger-muted">PlaENC no guarda tu número en claro: conserva una huella protegida para reconocer tus mensajes. El código vence en 10 minutos y solo puede usarse una vez. El mensaje y el borrador se procesan temporalmente para preparar una revisión; no usamos IA y no se crea el movimiento financiero hasta que confirmes.</p>
          <ConsentCheckbox checked={consentChecked} onChange={setConsentChecked} />
          <button type="button" disabled={busy || !consentChecked} onClick={createCode} className="btn btn-primary mt-4 min-h-11">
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
              <p className="mt-3 text-xs leading-5 text-ledger-muted">WhatsApp abrirá el texto listo; debes enviarlo. Después vuelve aquí y revisa el estado. Puedes retirar el permiso desvinculando el número; los movimientos que ya confirmaste permanecen en PlaENC.</p>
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

function ConsentCheckbox({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm leading-6 text-ledger-muted">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="mt-1 size-4 shrink-0 accent-ledger-green" />
      <span>He leído la <a href="/privacidad" target="_blank" rel="noreferrer" className="font-medium text-ledger-green underline">política de privacidad</a> y autorizo el tratamiento descrito para el registro por WhatsApp. Entiendo que Meta procesa el transporte de los mensajes y que puedo retirar esta autorización desvinculando el número.</span>
    </label>
  )
}
