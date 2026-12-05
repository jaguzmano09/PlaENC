'use client'

import { FormEvent, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { TurnstileChallenge } from '@/components/TurnstileChallenge'

type Mode = 'login' | 'signup' | 'magic' | 'recovery'

const TERMS_VERSION = '2026-11-08'
const PRIVACY_VERSION = '2026-11-20.2'
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaReset, setCaptchaReset] = useState(0)
  const [canResend, setCanResend] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const fragment = new URLSearchParams(window.location.hash.slice(1))
    if (params.get('recovery') === '1') setMode('recovery')
    if (params.has('confirmation_error')) {
      setError('El enlace de confirmación venció, ya fue utilizado o no es válido. Escribe tu correo para solicitar uno nuevo.')
      setCanResend(true)
      return
    }
    if (!params.has('code') && !params.has('error_code') && !fragment.has('access_token')) return
    const errorCode = params.get('error_code')
    if (errorCode) {
      setError(errorCode === 'otp_expired'
        ? 'El enlace de confirmación venció o ya fue utilizado. Escribe tu correo para solicitar uno nuevo.'
        : 'No pudimos confirmar el correo. Solicita un enlace nuevo e inténtalo otra vez.')
      setCanResend(true)
      return
    }

    const supabase = createClient()
    let active = true
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (active && event === 'SIGNED_IN' && session) window.location.replace('/')
    })
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      if (data.session) window.location.replace('/')
      else {
        setError('No pudimos completar la confirmación. Solicita un enlace nuevo e inténtalo otra vez.')
        setCanResend(true)
      }
    })
    return () => { active = false; listener.subscription.unsubscribe() }
  }, [])

  function selectMode(nextMode: Mode) {
    setMode(nextMode)
    setError('')
    setMessage('')
    setCanResend(false)
    setPassword('')
    setPasswordConfirmation('')
    setCaptchaToken('')
    setCaptchaReset((count) => count + 1)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')

    if (TURNSTILE_SITE_KEY && !captchaToken) {
      setError('Completa la verificación de seguridad para continuar.')
      return
    }

    if (mode === 'signup') {
      if (!acceptedTerms) {
        setError('Debes aceptar los Términos de uso y la Política de privacidad para crear tu cuenta.')
        return
      }
      if (password !== passwordConfirmation) {
        setError('Las contraseñas no coinciden.')
        return
      }
    }

    setLoading(true)
    const supabase = createClient()

    if (mode === 'magic') {
      const { error: magicError } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          shouldCreateUser: false,
          captchaToken: captchaToken || undefined,
          emailRedirectTo: getEmailConfirmationReturnUrl(),
        },
      })
      setCaptchaToken('')
      setCaptchaReset((count) => count + 1)
      setMessage(magicError ? '' : 'Si existe una cuenta con ese correo, recibirás un enlace para iniciar sesión.')
      if (magicError) setError(magicError.status === 429 ? 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.' : 'No pudimos enviar el enlace. Inténtalo más tarde.')
      setLoading(false)
      return
    }

    if (mode === 'recovery') {
      const { error: recoveryError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        captchaToken: captchaToken || undefined,
        redirectTo: getPasswordRecoveryReturnUrl(),
      })
      setCaptchaToken('')
      setCaptchaReset((count) => count + 1)
      setMessage(recoveryError ? '' : 'Si existe una cuenta con ese correo, recibirás instrucciones para recuperar el acceso.')
      if (recoveryError) setError(recoveryError.status === 429 ? 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.' : 'No pudimos procesar la solicitud. Inténtalo más tarde.')
      setLoading(false)
      return
    }

    if (mode === 'login') {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken: captchaToken || undefined } })
      setCaptchaToken('')
      setCaptchaReset((count) => count + 1)
      if (signInError) {
        setError(signInError.status === 429
          ? 'Demasiados intentos. Espera un momento y vuelve a intentarlo.'
          : signInError.code === 'email_not_confirmed'
            ? 'Confirma tu correo antes de entrar. Puedes solicitar un enlace nuevo.'
            : 'No pudimos iniciar sesión. Verifica tus datos e inténtalo de nuevo.')
        setCanResend(signInError.code === 'email_not_confirmed')
      }
      else window.location.assign(getSafeReturnPath())
      setLoading(false)
      return
    }

    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        captchaToken: captchaToken || undefined,
        emailRedirectTo: getEmailConfirmationReturnUrl(),
        data: {
          terms_version: TERMS_VERSION,
          privacy_version: PRIVACY_VERSION,
          terms_accepted_at: new Date().toISOString(),
        },
      },
    })
    setCaptchaToken('')
    setCaptchaReset((count) => count + 1)

    if (signUpError) {
      setError(signUpError.status === 429 ? 'Demasiados intentos. Espera un momento y vuelve a intentarlo.' : 'No pudimos crear la cuenta. Revisa tus datos e inténtalo de nuevo.')
    } else if (data.session) {
      window.location.assign(getSafeReturnPath())
    } else {
      setMessage('Revisa tu correo para confirmar tu cuenta antes de iniciar sesión.')
      setCanResend(true)
    }
    setLoading(false)
  }

  async function resendConfirmation() {
    if (!email.trim()) {
      setError('Escribe tu correo electrónico para solicitar un enlace nuevo.')
      return
    }
    if (TURNSTILE_SITE_KEY && !captchaToken) {
      setError('Completa la verificación de seguridad para continuar.')
      return
    }
    setLoading(true)
    setError('')
    const supabase = createClient()
    const { error: resendError } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { captchaToken: captchaToken || undefined, emailRedirectTo: getEmailConfirmationReturnUrl() },
    })
    setCaptchaToken('')
    setCaptchaReset((count) => count + 1)
    setMessage(resendError ? '' : 'Si el correo tiene una confirmación pendiente, recibirás un enlace nuevo.')
    if (resendError) setError(resendError.status === 429 ? 'Demasiados intentos. Espera un momento y vuelve a intentarlo.' : 'No pudimos solicitar otro enlace. Inténtalo más tarde.')
    setLoading(false)
  }

  return (
    <div>
      <section className="relative mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pb-24 sm:pt-20 lg:px-8">
        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1.25fr)_minmax(23rem,.75fr)] lg:gap-16">
          <div className="relative z-10 max-w-2xl pt-2">
            <p className="eyebrow">Tu espacio financiero personal</p>
            <h1 className="mt-5 font-serif text-5xl leading-[0.92] tracking-tight text-ledger-text sm:text-6xl lg:text-7xl">
              Entiende tu dinero.<br />
              <span className="text-ledger-green">Decide con tranquilidad.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-ledger-muted sm:text-lg">
              Registra movimientos, organiza presupuestos y conserva el contexto que necesitas para tomar mejores decisiones cotidianas.
            </p>
            <p className="mt-4 max-w-xl text-sm leading-6 text-ledger-text">
              Tú revisas y confirmas cada dato antes de que afecte tus saldos, presupuestos o resúmenes.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#acceso" onClick={() => selectMode('signup')} className="btn btn-primary">Crear mi cuenta</a>
              <a href="#como-funciona" className="btn btn-secondary">Conocer la plataforma</a>
            </div>
            <p className="mt-4 flex items-center gap-2 text-xs text-ledger-muted">
              <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
              Las integraciones de correo y captura por foto se habilitan progresivamente según su confiabilidad.
            </p>
          </div>

          <section id="acceso" aria-labelledby="access-title" className="relative z-10 scroll-mt-6 rounded-[1.75rem] border border-ledger-line bg-white/95 p-6 shadow-[0_20px_50px_rgba(20,37,29,0.11)] sm:p-8">
            <div className="flex rounded-xl bg-ledger-paper p-1" role="tablist" aria-label="Acceso a la plataforma">
              <button type="button" role="tab" aria-selected={mode === 'login'} onClick={() => selectMode('login')} className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-ledger-green/30 ${mode === 'login' ? 'bg-white text-ledger-green shadow-sm' : 'text-ledger-muted hover:text-ledger-text'}`}>Iniciar sesión</button>
              <button type="button" role="tab" aria-selected={mode === 'signup'} onClick={() => selectMode('signup')} className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-ledger-green/30 ${mode === 'signup' ? 'bg-white text-ledger-green shadow-sm' : 'text-ledger-muted hover:text-ledger-text'}`}>Crear cuenta</button>
            </div>

            <div className="mt-7">
              <p className="eyebrow">{mode === 'signup' ? 'Crea tu espacio' : mode === 'recovery' ? 'Recuperación segura' : mode === 'magic' ? 'Acceso por correo' : 'Qué bueno verte'}</p>
              <h2 id="access-title" className="mt-2 font-serif text-3xl tracking-tight text-ledger-text">{mode === 'signup' ? 'Empieza con claridad' : mode === 'recovery' ? 'Recupera tu acceso' : mode === 'magic' ? 'Entra con un enlace' : 'Continúa donde quedaste'}</h2>
              <p className="mt-2 text-sm leading-6 text-ledger-muted">{mode === 'signup' ? 'Configura tu espacio y registra tu primer movimiento a tu ritmo.' : mode === 'recovery' ? 'Te enviaremos un enlace seguro para elegir una contraseña nueva.' : mode === 'magic' ? 'Te enviaremos un enlace de un solo uso para entrar sin contraseña.' : 'Accede a tu espacio financiero personal.'}</p>
            </div>

            <form className="mt-6 space-y-5" onSubmit={submit}>
              <label className="block text-sm font-medium text-ledger-text">Correo electrónico
                <input className="input mt-2 min-h-12 w-full px-4" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
              </label>
              {mode !== 'magic' && mode !== 'recovery' && <label className="block text-sm font-medium text-ledger-text">Contraseña
                <input className="input mt-2 min-h-12 w-full px-4" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
                {mode === 'signup' && <span className="mt-1.5 block text-xs font-normal leading-5 text-ledger-muted">Usa al menos 8 caracteres y una contraseña que no reutilices.</span>}
              </label>}
              {mode === 'signup' && <>
                <label className="block text-sm font-medium text-ledger-text">Confirmar contraseña
                  <input className="input mt-2 min-h-12 w-full px-4" type="password" autoComplete="new-password" minLength={8} required value={passwordConfirmation} onChange={(event) => setPasswordConfirmation(event.target.value)} />
                </label>
                <label className="flex items-start gap-3 rounded-xl border border-ledger-line bg-ledger-paper/60 p-3 text-sm leading-5 text-ledger-muted">
                  <input type="checkbox" checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-ledger-line text-ledger-green focus:ring-ledger-green" required />
                  <span>He leído y acepto los <a className="font-medium text-ledger-green underline underline-offset-2" href="/terminos" target="_blank">Términos de uso</a> y la <a className="font-medium text-ledger-green underline underline-offset-2" href="/privacidad" target="_blank">Política de privacidad</a>.</span>
                </label>
              </>}
              {error && <p role="alert" className="feedback feedback-error">{error}</p>}
              {message && <p role="status" className="feedback feedback-success">{message}</p>}
              {canResend && <button type="button" onClick={resendConfirmation} disabled={loading} className="text-sm font-semibold text-ledger-green underline underline-offset-2 disabled:opacity-60">Enviar otro enlace de confirmación</button>}
              {TURNSTILE_SITE_KEY && <TurnstileChallenge siteKey={TURNSTILE_SITE_KEY} onToken={setCaptchaToken} resetCount={captchaReset} />}
              <button className="btn btn-primary btn-full min-h-12" disabled={loading}>{loading ? 'Procesando...' : mode === 'signup' ? 'Crear mi cuenta' : mode === 'recovery' ? 'Enviar instrucciones' : mode === 'magic' ? 'Enviar enlace de acceso' : 'Entrar a mi espacio'}</button>
            </form>
            {mode === 'login' && <div className="mt-5 space-y-3 text-center text-sm text-ledger-muted"><p>¿Aún no tienes cuenta? <button type="button" onClick={() => selectMode('signup')} className="font-semibold text-ledger-green underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-ledger-green/30">Crear cuenta</button></p><p className="flex flex-wrap justify-center gap-x-4 gap-y-2"><button type="button" onClick={() => selectMode('magic')} className="font-semibold text-ledger-green underline underline-offset-2">Entrar con un enlace</button><button type="button" onClick={() => selectMode('recovery')} className="font-semibold text-ledger-green underline underline-offset-2">Olvidé mi contraseña</button></p></div>}
            {(mode === 'magic' || mode === 'recovery') && <p className="mt-5 text-center text-sm text-ledger-muted"><button type="button" onClick={() => selectMode('login')} className="font-semibold text-ledger-green underline underline-offset-2">Volver al inicio de sesión</button></p>}
          </section>
        </div>
      </section>

      <section id="como-funciona" className="relative z-10 border-y border-ledger-line/80 bg-white/70 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl"><p className="eyebrow">Cómo funciona</p><h2 className="mt-3 font-serif text-3xl tracking-tight text-ledger-text sm:text-4xl">Control para lo cotidiano, contexto para decidir.</h2><p className="mt-3 leading-7 text-ledger-muted">La plataforma reúne las tareas financieras que se repiten cada mes sin convertirlas en un tablero difícil de entender.</p></div>
          <div className="mt-9 grid gap-4 md:grid-cols-3">
            <Feature number="01" title="Configura tu espacio" description="Crea cuentas, categorías y presupuestos que reflejen tu forma real de manejar el dinero." />
            <Feature number="02" title="Registra y revisa" description="Añade movimientos manualmente o usa herramientas asistidas. Las automatizaciones esperan tu revisión." />
            <Feature number="03" title="Decide con contexto" description="Consulta disponible, presupuesto, actividad y pendientes sin perder de vista lo importante." />
          </div>
        </div>
      </section>

      <section className="relative z-10 mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[.9fr_1.1fr] lg:items-center">
          <div><p className="eyebrow">Diseñada para darte control</p><h2 className="mt-3 font-serif text-3xl tracking-tight text-ledger-text sm:text-4xl">Tus decisiones siguen siendo tuyas.</h2><p className="mt-4 leading-7 text-ledger-muted">La plataforma está diseñada para que un dato automático no modifique tus finanzas sin tu confirmación. El correo y la captura por foto son opcionales y se habilitan progresivamente mientras comprobamos que funcionen con fiabilidad.</p><a href="/seguridad" className="btn btn-secondary mt-6">Conocer nuestras prácticas</a></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <TrustCard title="Revisión antes de impacto" description="Solo los movimientos confirmados afectan tus cálculos financieros." />
            <TrustCard title="Integraciones opcionales" description="Tú decides cuándo usar correo o captura inteligente." />
            <TrustCard title="Privacidad visible" description="Consulta cómo se usa tu información antes de crear una cuenta." />
            <TrustCard title="Producto en evolución" description="Tu feedback ayuda a mejorar las integraciones con criterio y responsabilidad." />
          </div>
        </div>
      </section>

      <section className="relative z-10 bg-ledger-green px-4 py-14 text-white sm:px-6 sm:py-16 lg:px-8">
        <div className="mx-auto max-w-3xl text-center"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/70">Nuestro propósito</p><h2 className="mt-3 font-serif text-3xl leading-tight sm:text-4xl">Hacer que el control financiero personal sea más claro, humano y práctico.</h2><p className="mt-4 text-sm leading-6 text-white/75">PlaENC es un proyecto independiente creado para transformar movimientos cotidianos en información útil para quien los registra.</p></div>
      </section>
    </div>
  )
}

function getEmailConfirmationReturnUrl() {
  const origin = process.env.NODE_ENV === 'production' ? 'https://plaenc.vercel.app' : window.location.origin
  return `${origin}/login`
}

function getPasswordRecoveryReturnUrl() {
  const origin = process.env.NODE_ENV === 'production' ? 'https://plaenc.vercel.app' : window.location.origin
  return `${origin}/actualizar-contrasena`
}

function getSafeReturnPath() {
  const next = new URLSearchParams(window.location.search).get('next')
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/'
}

function Feature({ number, title, description }: { number: string; title: string; description: string }) {
  return <article className="surface-card p-5"><p className="text-xs font-semibold tracking-[0.16em] text-ledger-green">{number}</p><h3 className="mt-4 font-serif text-2xl text-ledger-text">{title}</h3><p className="mt-2 text-sm leading-6 text-ledger-muted">{description}</p></article>
}

function TrustCard({ title, description }: { title: string; description: string }) {
  return <article className="rounded-2xl border border-ledger-line bg-white/90 p-5 shadow-[0_10px_28px_rgba(20,37,29,0.055)]"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ledger-green/10 text-ledger-green" aria-hidden="true">✓</span><h3 className="mt-4 font-semibold text-ledger-text">{title}</h3><p className="mt-2 text-sm leading-6 text-ledger-muted">{description}</p></article>
}
