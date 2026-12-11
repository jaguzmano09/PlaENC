'use client'

export default function WorkspaceError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section role="alert" className="surface-card mx-auto mt-6 max-w-2xl p-6 sm:p-8">
      <h1 className="font-serif text-2xl text-ledger-text">No pudimos cargar esta información</h1>
      <p className="mt-3 text-sm leading-6 text-ledger-muted">No podemos mostrar tus datos en este momento. Revisa tu conexión y vuelve a intentarlo.</p>
      <button type="button" onClick={reset} className="btn btn-primary mt-5">Volver a intentar</button>
    </section>
  )
}
