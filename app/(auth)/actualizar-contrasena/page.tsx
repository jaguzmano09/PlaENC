'use client'

import Link from 'next/link'
import { FormEvent, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function UpdatePasswordPage() {
  const [ready, setReady] = useState(false)
  const [validRecovery, setValidRecovery] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    const recoveryLink = new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery'
    let recoveryVerifiedByEvent = false
    let active = true
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return
      if (event === 'PASSWORD_RECOVERY' && session) {
        recoveryVerifiedByEvent = true
        setValidRecovery(true)
        setReady(true)
      }
    })
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setValidRecovery(Boolean(data.session && (recoveryLink || recoveryVerifiedByEvent)))
      setReady(true)
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.')
      return
    }
    if (password !== confirmation) {
      setError('Las contraseñas no coinciden.')
      return
    }

    setLoading(true)
    const supabase = createClient()
    const { error: updateError } = await supabase.auth.updateUser({ password })
    if (updateError) {
      setError(updateError.status === 429 ? 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.' : 'No pudimos actualizar la contraseña. Solicita un enlace nuevo e inténtalo otra vez.')
      setLoading(false)
      return
    }

    setMessage('Tu contraseña se actualizó correctamente. Te llevaremos a tu espacio.')
    window.setTimeout(() => window.location.assign('/'), 900)
  }

  return (
    <section className="mx-auto max-w-xl px-4 py-20 sm:py-28">
      <div className="rounded-2xl border border-ledger-line bg-white p-6 shadow-sm sm:p-9">
        <p className="eyebrow">PlaENC · Acceso seguro</p>
        <h1 className="mt-2 font-serif text-3xl text-ledger-text">Crea una contraseña nueva</h1>
        {!ready ? <p className="mt-3 text-sm leading-6 text-ledger-muted">Verificando el enlace…</p> : !validRecovery ? (
          <>
            <p className="mt-3 text-sm leading-6 text-ledger-muted">Este enlace no es válido o ya venció. Solicita uno nuevo desde el acceso.</p>
            <Link href="/login?recovery=1" className="btn btn-primary mt-7">Solicitar otro enlace</Link>
          </>
        ) : (
          <form onSubmit={updatePassword} className="mt-6 space-y-5">
            <p className="text-sm leading-6 text-ledger-muted">Elige una contraseña de al menos 8 caracteres que no uses en otros servicios.</p>
            <label className="block text-sm font-medium text-ledger-text">Nueva contraseña
              <input className="input mt-2 min-h-12 w-full px-4" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
            <label className="block text-sm font-medium text-ledger-text">Confirma la contraseña
              <input className="input mt-2 min-h-12 w-full px-4" type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
            </label>
            {error && <p role="alert" className="feedback feedback-error">{error}</p>}
            {message && <p role="status" className="feedback feedback-success">{message}</p>}
            <button className="btn btn-primary btn-full min-h-12" disabled={loading}>{loading ? 'Guardando…' : 'Actualizar contraseña'}</button>
          </form>
        )}
      </div>
    </section>
  )
}
