import type { Metadata } from 'next'
import { CoffeeLandscapeArt } from '@/components/brand/CoffeeOriginArt'

export const metadata: Metadata = {
  title: 'Tu plata, en contexto',
  description: 'Organiza tus movimientos, cuentas y presupuestos; consulta tus inversiones y registra gastos desde Telegram.',
  alternates: { canonical: '/inicio' },
  openGraph: {
    title: 'Organiza tu plata y tu portafolio en contexto | PlaENC',
    description: 'Registra tus movimientos, organiza tus cuentas y conecta Trii para consultar tus inversiones en un solo portafolio.',
    url: '/inicio',
  },
}

const steps = [
  { title: 'Ubica tu plata', detail: 'Agrega tus cuentas y, cuando existan, sus bolsillos.' },
  { title: 'Registra lo que pasó', detail: 'Cada movimiento queda asociado a un lugar y a su categoría.' },
  { title: 'Consulta con contexto', detail: 'Revisa el disponible y encuentra tus movimientos por mes.' },
]

export default function HomePage() {
  return (
    <>
      <section className="public-coffee-hero relative overflow-hidden border-b border-ledger-line bg-ledger-paper">
        <div className="coffee-page-watermark" aria-hidden="true"><CoffeeLandscapeArt /></div>
        <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[1fr_.9fr] lg:gap-16 lg:px-8 lg:py-28">
          <div>
            <h1 className="max-w-2xl font-serif text-5xl leading-[1.02] tracking-tight text-ledger-text sm:text-6xl lg:text-[4.4rem]">
              Toda tu plata.<br />Un panorama más claro.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-ledger-muted">
              Registra lo que entra y sale, descubre cuánto queda en tus presupuestos y reúne tus inversiones en un solo lugar.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a href="/login" className="btn btn-primary">Empezar a organizarme</a>
              <a href="#como-funciona" className="btn btn-secondary">Ver cómo funciona</a>
            </div>
            <p className="mt-5 text-sm leading-6 text-ledger-muted">Pensado para tus finanzas en Colombia, también con cuentas en otras monedas.</p>
            <p className="mt-2 text-sm leading-6 text-ledger-muted">¿Inviertes en Trii? <a href="#portfolio-feature-heading" className="font-medium text-ledger-green underline underline-offset-4">Conoce el portafolio.</a></p>
          </div>

          <figure aria-label="Ejemplo ilustrativo de cómo se relacionan una cuenta, un bolsillo y su categoría" className="relative mx-auto w-full max-w-lg">
            <div className="relative overflow-hidden rounded-2xl bg-white p-5 shadow-[0_16px_48px_rgba(20,37,29,0.12)] sm:p-7">
              <div className="flex items-center justify-between border-b border-ledger-line pb-5">
                <div><p className="text-sm font-semibold text-ledger-text">Un ejemplo de tu mes</p><p className="mt-1 text-xs text-ledger-muted">Datos ilustrativos · COP</p></div>
                <span className="rounded-full bg-ledger-green/10 px-3 py-1 text-xs font-semibold text-ledger-green">Este mes</span>
              </div>
              <div className="mt-6 rounded-2xl bg-ledger-paper p-4 sm:p-5">
                <p className="text-xs font-medium text-ledger-muted">Cuenta</p>
                <p className="mt-1 text-lg font-semibold text-ledger-text">Mi cuenta principal</p>
                <div className="my-4 h-px bg-ledger-line" />
                <div className="flex items-start justify-between gap-3">
                  <div><p className="text-xs font-medium text-ledger-muted">Bolsillo</p><p className="mt-1 font-semibold text-ledger-text">Viaje</p></div>
                  <svg aria-hidden="true" className="mt-2 shrink-0 text-ledger-green" width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  <div className="text-right"><p className="text-xs font-medium text-ledger-muted">Categoría</p><p className="mt-1 font-semibold text-ledger-text">Viajes</p></div>
                </div>
              </div>
              <div className="mt-5 flex items-end justify-between gap-3">
                <div><p className="text-sm text-ledger-muted">Disponible en este bolsillo</p><p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight text-ledger-text">$ 320.000</p></div>
                <span className="rounded-xl bg-ledger-green px-3 py-2 text-xs font-medium text-white">En contexto</span>
              </div>
            </div>
          </figure>
        </div>
      </section>

      <section id="como-funciona" className="mx-auto max-w-6xl scroll-mt-12 px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="max-w-2xl"><h2 className="font-serif text-4xl tracking-tight text-ledger-text">De un movimiento a una idea clara.</h2><p className="mt-4 text-lg leading-7 text-ledger-muted">Empieza con lo que ya haces cada día. PlaENC conecta el registro con el lugar donde tienes tu dinero.</p></div>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {steps.map((step, index) => <article key={step.title} className="border-t-2 border-ledger-green pt-5"><p className="text-sm font-semibold tabular-nums text-ledger-green">{String(index + 1).padStart(2, '0')}</p><h3 className="mt-4 text-xl font-semibold text-ledger-text">{step.title}</h3><p className="mt-3 leading-7 text-ledger-muted">{step.detail}</p></article>)}
        </div>
      </section>

      <section aria-labelledby="features-heading" className="overflow-hidden border-y border-ledger-line bg-[#e9efdf]/75">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="max-w-2xl">
            <h2 id="features-heading" className="font-serif text-4xl leading-tight text-ledger-text sm:text-5xl">Tu día a día, con más contexto.</h2>
            <p className="mt-4 text-lg leading-8 text-ledger-muted">Desde un café hasta tus pagos del mes, encuentra cada cosa en su lugar.</p>
          </div>
          <div className="mt-10 grid gap-5 lg:grid-cols-2">
            <article className="rounded-[1.75rem] border border-[#a9ba98] bg-white/75 p-6 sm:p-8">
              <span className="inline-block rounded-full bg-ledger-green px-4 py-2 text-xs font-semibold text-white">Cuentas y presupuestos</span>
              <h3 className="mt-7 font-serif text-3xl text-ledger-text">Sabe dónde está tu dinero.</h3>
              <p className="mt-3 max-w-lg leading-7 text-ledger-muted">Organiza cuentas y bolsillos por categoría. Consulta lo asignado, lo gastado y lo disponible durante el mes.</p>
              <div className="mt-7 flex flex-wrap gap-2 text-sm text-ledger-green"><span className="rounded-full border border-ledger-green/20 px-3 py-1.5">Cuentas y bolsillos</span><span className="rounded-full border border-ledger-green/20 px-3 py-1.5">Presupuestos</span><span className="rounded-full border border-ledger-green/20 px-3 py-1.5">Otras monedas</span></div>
            </article>
            <article className="rounded-[1.75rem] border border-[#d5c098] bg-[#fffaf0]/85 p-6 sm:p-8">
              <span className="inline-block rounded-full bg-[#855c3e] px-4 py-2 text-xs font-semibold text-white">Telegram</span>
              <h3 className="mt-7 font-serif text-3xl text-ledger-text">Regístralo cuando sucede.</h3>
              <p className="mt-3 max-w-lg leading-7 text-ledger-muted">Vincula tu cuenta y escribe un gasto o ingreso en el chat. Revisa el destino y confirma antes de guardarlo.</p>
              <div className="mt-6 max-w-sm rounded-2xl rounded-bl-sm border border-[#d5c098] bg-white/80 px-4 py-3 text-sm text-ledger-text"><span className="block text-xs text-ledger-muted">Ejemplo de mensaje</span><span className="mt-1 block font-medium">Gasté 10.000 en almuerzo</span></div>
            </article>
          </div>
          <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-[#d9cba8] bg-[#f8efd9]/80 px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
            <div><h3 className="font-semibold text-ledger-text">También puedes organizar tus pagos recurrentes y tu lista de mercado.</h3><p className="mt-1 text-sm leading-6 text-ledger-muted">Lleva seguimiento de lo que necesitas pagar y de tus compras, a tu ritmo.</p></div>
            <a href="/login" className="shrink-0 font-semibold text-ledger-green underline underline-offset-4">Conocer PlaENC</a>
          </div>
        </div>
      </section>

      <section aria-labelledby="portfolio-feature-heading" className="border-y border-ledger-line bg-white/65">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1.05fr_.95fr] lg:gap-16 lg:px-8">
          <div>
            <p className="text-sm font-semibold text-ledger-green">Una vista más amplia de tu plata</p>
            <h2 id="portfolio-feature-heading" className="mt-3 max-w-xl font-serif text-4xl leading-tight tracking-tight text-ledger-text sm:text-5xl">
              Tus inversiones también tienen su lugar.
            </h2>
            <p className="mt-5 max-w-xl text-lg leading-8 text-ledger-muted">
              Conecta tu cuenta de Trii con permisos de solo lectura y consulta las posiciones autorizadas junto a otras inversiones que agregues manualmente. Cada persona conecta su propia cuenta y conserva sus datos privados.
            </p>
            <ul className="mt-6 grid grid-cols-2 gap-3 text-sm leading-6 text-ledger-text sm:gap-4">
              <li className="flex gap-3"><span aria-hidden="true" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-ledger-green" />Acciones y fondos en una sola vista</li>
              <li className="flex gap-3"><span aria-hidden="true" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-ledger-harvest" />Valores en moneda original y estimado COP</li>
              <li className="flex gap-3"><span aria-hidden="true" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-ledger-roast" />Trii se autoriza directamente; PlaENC no opera por ti</li>
              <li className="flex gap-3"><span aria-hidden="true" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-ledger-green/50" />Otras posiciones se pueden agregar manualmente</li>
            </ul>
            <p className="mt-5 max-w-xl text-xs leading-5 text-ledger-muted">
              Las cotizaciones pueden llegar diferidas y no son tiempo real. La conversión a COP es una referencia, no un saldo disponible.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a href="/login?next=%2Finversiones" className="btn btn-primary">Explorar mi portafolio</a>
              <a href="/privacidad" className="text-sm font-medium text-ledger-green underline underline-offset-4">Lee sobre privacidad</a>
            </div>
          </div>

          <PortfolioIllustration />
        </div>
      </section>

      <section className="border-t border-ledger-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-7 px-4 py-14 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div><h2 className="font-serif text-3xl text-ledger-text">Tus registros merecen cuidado.</h2><p className="mt-3 max-w-2xl leading-7 text-ledger-muted">Tú decides qué registrar y confirmar. Conoce cómo PlaENC trata tus datos y qué información compartes al conectar servicios.</p></div>
          <a href="/privacidad" className="btn btn-secondary shrink-0">Conoce cómo tratamos tus datos</a>
        </div>
      </section>
    </>
  )
}

function PortfolioIllustration() {
  return (
    <figure className="relative mx-auto w-full max-w-xl rounded-[2rem] border border-ledger-line bg-ledger-paper/75 p-5 sm:p-7">
      <figcaption className="flex flex-wrap items-start justify-between gap-3 border-b border-ledger-line pb-4">
        <div>
          <p className="font-serif text-2xl text-ledger-text">Tu portafolio, en contexto</p>
          <p className="mt-1 text-sm text-ledger-muted">Vista ilustrativa · no representa una cuenta real</p>
        </div>
        <span className="rounded-full border border-ledger-green/20 bg-white/75 px-3 py-1 text-xs font-semibold text-ledger-green">Conector disponible: Trii</span>
      </figcaption>
      <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-4 py-6 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-7">
        <svg role="img" aria-labelledby="portfolio-chart-title portfolio-chart-desc" viewBox="0 0 128 128" className="h-28 w-28 sm:h-40 sm:w-40">
          <title id="portfolio-chart-title">Ejemplo ilustrativo de distribución de inversiones</title>
          <desc id="portfolio-chart-desc">Acciones 48 por ciento, fondos 32 por ciento y efectivo 20 por ciento. Son valores ficticios para explicar la vista.</desc>
          <circle cx="64" cy="64" r="43" fill="none" stroke="rgb(var(--line))" strokeWidth="14" />
          <circle cx="64" cy="64" r="43" fill="none" stroke="rgb(var(--moss))" strokeWidth="14" strokeDasharray="130 270" strokeDashoffset="0" transform="rotate(-90 64 64)" />
          <circle cx="64" cy="64" r="43" fill="none" stroke="rgb(var(--harvest))" strokeWidth="14" strokeDasharray="86 270" strokeDashoffset="-133" transform="rotate(-90 64 64)" />
          <circle cx="64" cy="64" r="43" fill="none" stroke="rgb(var(--roast))" strokeWidth="14" strokeDasharray="54 270" strokeDashoffset="-222" transform="rotate(-90 64 64)" />
          <text x="64" y="61" textAnchor="middle" className="fill-ledger-text" fontSize="10" fontWeight="600">POR TIPO</text>
          <text x="64" y="76" textAnchor="middle" className="fill-ledger-muted" fontSize="8">de activo</text>
        </svg>
        <ul aria-label="Composición ficticia del ejemplo" className="min-w-0 space-y-3 text-sm">
          <li className="flex items-center justify-between gap-2 border-b border-ledger-line/80 pb-2"><span className="flex min-w-0 items-center gap-2"><i aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-ledger-green" /><span>Acciones</span></span><strong className="tabular-nums">48%</strong></li>
          <li className="flex items-center justify-between gap-2 border-b border-ledger-line/80 pb-2"><span className="flex min-w-0 items-center gap-2"><i aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-ledger-harvest" /><span>Fondos</span></span><strong className="tabular-nums">32%</strong></li>
          <li className="flex items-center justify-between gap-2"><span className="flex min-w-0 items-center gap-2"><i aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-ledger-roast" /><span>Efectivo</span></span><strong className="tabular-nums">20%</strong></li>
        </ul>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ledger-line pt-4 text-xs text-ledger-muted">
        <span>Trii · conexión de solo lectura</span>
        <span>Autorizas desde tu cuenta de Trii</span>
      </div>
    </figure>
  )
}
