import { acceptCurrentDocuments } from '@/lib/actions/consent'

export default async function ConsentimientoPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next } = await searchParams

  return (
    <div className="mx-auto max-w-2xl py-6 sm:py-10">
      <section className="surface-card overflow-hidden">
        <div className="border-b border-ledger-line bg-ledger-paper px-6 py-8 sm:px-9 sm:py-10">
          <h1 className="font-serif text-3xl tracking-tight text-ledger-text sm:text-4xl">Antes de continuar, revisa estos cambios.</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-ledger-muted">Queremos que sepas cómo funciona la plataforma y cómo se trata la información antes de volver a tu espacio financiero.</p>
        </div>
        <div className="p-6 sm:p-9">
          <div className="space-y-3">
            <a href="/terminos" target="_blank" rel="noopener noreferrer" className="group flex items-center justify-between gap-4 rounded-xl border border-ledger-line bg-ledger-paper/50 p-4 transition hover:border-ledger-green/35 hover:bg-ledger-green/5 focus:outline-none focus-visible:ring-4 focus-visible:ring-ledger-green/15">
              <span><span className="block font-semibold text-ledger-text">Términos de uso</span><span className="mt-1 block text-sm text-ledger-muted">Uso responsable, disponibilidad de funciones y cambios del producto.</span></span><svg aria-hidden="true" className="h-4 w-4 shrink-0 text-ledger-green transition-transform group-hover:translate-x-0.5" viewBox="0 0 16 16" fill="none"><path d="M6 3h7v7M13 3 6 10M11 9v4H3V5h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </a>
            <a href="/privacidad" target="_blank" rel="noopener noreferrer" className="group flex items-center justify-between gap-4 rounded-xl border border-ledger-line bg-ledger-paper/50 p-4 transition hover:border-ledger-green/35 hover:bg-ledger-green/5 focus:outline-none focus-visible:ring-4 focus-visible:ring-ledger-green/15">
              <span><span className="block font-semibold text-ledger-text">Política de privacidad</span><span className="mt-1 block text-sm text-ledger-muted">Información que administras, integraciones y controles disponibles.</span></span><svg aria-hidden="true" className="h-4 w-4 shrink-0 text-ledger-green transition-transform group-hover:translate-x-0.5" viewBox="0 0 16 16" fill="none"><path d="M6 3h7v7M13 3 6 10M11 9v4H3V5h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </a>
          </div>
          {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{decodeURIComponent(error)}</p>}
          <form action={acceptCurrentDocuments} className="mt-7">
            {next && <input type="hidden" name="next" value={next} />}
            <button className="btn btn-primary min-h-12 w-full" type="submit">He leído y acepto los documentos vigentes</button>
          </form>
          <p className="mt-4 text-center text-xs leading-5 text-ledger-muted">La aceptación queda asociada a la versión vigente de cada documento. Si cambian de forma relevante, te pediremos revisarlos de nuevo.</p>
        </div>
      </section>
    </div>
  )
}
