'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'

type FirstUseGuideProps = {
  hasAccount: boolean
  hasIncome: boolean
  hasExpense: boolean
}

const steps = [
  {
    key: 'account',
    title: 'Crea una cuenta',
    description: 'Empieza con la cuenta donde está tu dinero. Si eliges bolsillos, crea al menos uno antes de registrar movimientos.',
    href: '/cuentas?create=1#crear-cuenta',
    action: 'Crear cuenta',
  },
  {
    key: 'income',
    title: 'Registra un ingreso',
    description: 'Elige la cuenta o el bolsillo y una categoría. PlaENC asigna esa categoría al destino y crea su presupuesto del período.',
    href: '/transacciones/nueva?type=Ingreso',
    action: 'Registrar ingreso',
  },
  {
    key: 'expense',
    title: 'Registra un gasto',
    description: 'El gasto usa la categoría y el presupuesto del destino elegido. Después podrás ver cuánto queda disponible.',
    href: '/transacciones/nueva?type=Gasto',
    action: 'Registrar gasto',
  },
] as const

export function FirstUseGuide({ hasAccount, hasIncome, hasExpense }: FirstUseGuideProps) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (hasExpense) return
    try {
      setVisible(window.localStorage.getItem('plaenc:first-use-guide:v1') !== 'dismissed')
    } catch {
      setVisible(true)
    }
  }, [hasExpense])

  if (!visible || hasExpense) return null

  const complete = { account: hasAccount, income: hasIncome, expense: false }
  const currentIndex = steps.findIndex((step) => !complete[step.key])

  return (
    <section className="first-use-guide" aria-labelledby="first-use-title">
      <div className="first-use-guide__intro">
        <div>
          <p className="first-use-guide__kicker">Un comienzo sencillo</p>
          <h2 id="first-use-title">Pon tus finanzas en contexto</h2>
          <p>Con tres pasos puedes registrar un movimiento y entender dónde queda tu dinero. No necesitas conectar un banco ni configurar todo ahora.</p>
        </div>
        <button type="button" onClick={() => {
          try {
            window.localStorage.setItem('plaenc:first-use-guide:v1', 'dismissed')
          } catch {
            // Dismissing the guide still works when browser storage is unavailable.
          }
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
                <Link href={step.href} className={isCurrent ? 'first-use-guide__action is-primary' : 'first-use-guide__action'}>
                  {isComplete ? 'Revisar' : step.action}
                </Link>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
