'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useGuideUser } from '@/components/ui/GuideUserContext'
import { saveUserGuide } from '@/lib/actions/user-guides'

type FirstUseGuideProps = {
  userId: string
  hasAccount: boolean
  hasIncome: boolean
  hasExpense: boolean
  pocketAccountId?: string
  resumed?: boolean
}

const steps = [
  {
    key: 'account',
    title: 'Crea una cuenta',
    description: 'Empieza con la cuenta donde está tu dinero. Si eliges bolsillos, crea al menos uno antes de registrar movimientos.',
    href: '/cuentas?create=1&guide=1#crear-cuenta',
    action: 'Crear cuenta',
  },
  {
    key: 'income',
    title: 'Registra un ingreso',
    description: 'Elige la cuenta o el bolsillo y una categoría. PlaENC asigna esa categoría al destino y crea su presupuesto del período.',
    href: '/transacciones/nueva?type=Ingreso&guide=1',
    action: 'Registrar ingreso',
  },
  {
    key: 'expense',
    title: 'Registra un gasto',
    description: 'El gasto usa la categoría y el presupuesto del destino elegido. Después podrás ver cuánto queda disponible.',
    href: '/transacciones/nueva?type=Gasto&guide=1',
    action: 'Registrar gasto',
  },
] as const

function FeatureGuide() {
  return <details className="feature-guide text-sm text-ledger-text">
    <summary className="feature-guide__summary">Explorar funciones <span>Encuentra cómo usar cada espacio</span></summary>
    <ul className="grid gap-3 pt-3 sm:grid-cols-2 lg:grid-cols-3">
      {[
        ['/cuentas', 'Cuentas y bolsillos', 'Crea los lugares donde guardas tu dinero y consulta sus categorías, monedas y saldos.'],
        ['/transacciones', 'Movimientos', 'Consulta, filtra y edita tus ingresos, gastos y transferencias.'],
        ['/transacciones/nueva', 'Nuevo movimiento', 'Registra un ingreso, gasto o transferencia en la cuenta o bolsillo correspondiente.'],
        ['/presupuestos/categorias', 'Presupuesto por categoría', 'Organiza categorías y consulta sus presupuestos y disponibles por período.'],
        ['/pagos-recurrentes', 'Pagos recurrentes', 'Organiza vencimientos y confirma el gasto cuando realices un pago.'],
        ['/mercado', 'Lista de mercado', 'Añade productos, sigue el total de tu compra y revisa los artículos antes de consolidarla.'],
        ['/revision', 'Centro de revisión', 'Revisa movimientos pendientes, duplicados y asignaciones de sobrantes antes de confirmarlos.'],
        ['/reglas', 'Sugerencias', 'Administra los destinos sugeridos a partir de descripciones repetidas.'],
        ['/correo', 'Correo', 'Administra la conexión de correo y revisa los movimientos importados.'],
        ['/transacciones/ocr', 'Registrar por foto', 'Envía un comprobante y revisa los datos extraídos antes de confirmar el movimiento.'],
        ['/inversiones', 'Portafolio', 'Consulta posiciones manuales y cortes disponibles de brokers por moneda.'],
        ['/configuracion', 'Configuración', 'Descarga tus datos, administra la cuenta y revisa el estado de las integraciones opcionales.'],
      ].map(([href, title, hint]) => <li key={href}><Link href={href} className="block rounded-xl border border-ledger-line bg-ledger-paper/80 p-3 hover:border-ledger-green">
        <strong className="block text-ledger-green">{title} →</strong>{hint}
      </Link></li>)}
    </ul>
  </details>
}

export function FirstUseGuide({ userId, hasAccount, hasIncome, hasExpense, pocketAccountId, resumed = false }: FirstUseGuideProps) {
  const [visible, setVisible] = useState(false)
  const [ready, setReady] = useState(false)
  const guideUser = useGuideUser()
  const onboarding = guideUser?.guides.find(item => item.route === '/onboarding')
  const storageKey = `plaenc:first-use-guide:v2:${userId}`

  useEffect(() => {
    try {
      setVisible(resumed || (!hasExpense && !onboarding?.dismissed && window.localStorage.getItem(storageKey) !== 'dismissed'))
    } catch {
      setVisible(resumed || (!hasExpense && !onboarding?.dismissed))
    }
    setReady(true)
    if (guideUser?.isNew && !onboarding) void saveUserGuide('/onboarding', 0, false)
  }, [hasExpense, storageKey, resumed, guideUser?.isNew, onboarding])

  if (!ready) return null
  if (!visible) return <section aria-label="Ayuda de PlaENC" className="dashboard-help"><div className="dashboard-help__heading"><div><strong>Conoce tu espacio</strong><p>Encuentra ayuda para comenzar o explorar PlaENC.</p></div><button type="button" onClick={() => {
    try { window.localStorage.removeItem(storageKey) } catch { /* The guide remains usable without browser storage. */ }
    void saveUserGuide('/onboarding', 0, false)
    setVisible(true)
  }} className="first-use-guide__reopen">Ver guía para empezar</button></div><FeatureGuide /></section>

  const complete = { account: hasAccount, income: hasIncome, expense: hasExpense }
  const currentIndex = steps.findIndex((step) => !complete[step.key])

  return (
    <section className="first-use-guide" aria-labelledby="first-use-title">
      <div className="first-use-guide__intro">
        <div>
          <p className="first-use-guide__kicker">Un comienzo sencillo</p>
          <h2 id="first-use-title">Pon tus finanzas en contexto</h2>
          <p>Con tres pasos puedes registrar un movimiento y entender dónde queda tu dinero. No necesitas conectar un banco ni configurar todo ahora.</p>
          {resumed && <p role="status">{currentIndex < 0 ? 'Ya completaste los tres pasos. Explora el resumen para ver tus movimientos en contexto.' : 'Tu avance se actualizó. Continúa cuando quieras con el siguiente paso.'}</p>}
        </div>
        <button type="button" onClick={() => {
          try {
            window.localStorage.setItem(storageKey, 'dismissed')
          } catch {
            // Dismissing the guide still works when browser storage is unavailable.
          }
          void saveUserGuide('/onboarding', 0, true)
          setVisible(false)
        }} className="first-use-guide__dismiss">Ocultar guía</button>
      </div>
      <ol className="first-use-guide__steps">
        {steps.map((step, index) => {
          const isComplete = complete[step.key]
          const isCurrent = !isComplete && index === currentIndex
          return (
            <li key={step.key} className={isComplete ? 'is-complete' : isCurrent ? 'is-current' : ''}>
              <span className="first-use-guide__step-mark" aria-hidden="true">{isComplete ? '✓' : index + 1}</span>
              <div className="first-use-guide__step-copy">
                <div className="first-use-guide__step-heading">
                  <h3>{step.title}</h3>
                  <span>{isComplete ? 'Listo' : isCurrent ? 'Siguiente' : 'Cuando quieras'}</span>
                </div>
                <p>{step.description}</p>
                <Link href={step.key === 'income' && !hasIncome && pocketAccountId ? `/cuentas?focus=${pocketAccountId}&guide_next=1#cuenta-${pocketAccountId}` : step.href} className={isCurrent ? 'first-use-guide__action is-primary' : 'first-use-guide__action'}>
                  {step.key === 'income' && !hasIncome && pocketAccountId ? 'Crear el primer bolsillo' : isComplete ? 'Revisar' : step.action}
                </Link>
              </div>
            </li>
          )
        })}
      </ol>
      <FeatureGuide />
    </section>
  )
}
