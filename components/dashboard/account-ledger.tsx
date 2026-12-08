import Link from 'next/link'
import { groupDashboardAccounts, type DashboardDestination } from './group-accounts'

const money = (value: number) => value.toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })

export default function AccountLedger({ accounts, destinations, period }: {
  accounts: Parameters<typeof groupDashboardAccounts>[0]
  destinations: DashboardDestination[]
  period: string
}) {
  const groups = groupDashboardAccounts(accounts, destinations)
  const relevant = groups.filter((group) => group.activePeriodActivity)
  const quiet = groups.filter((group) => !group.activePeriodActivity)

  function renderAccount(group: (typeof groups)[number], index: number) {
    return (
      <details id={`cuenta-${group.id}`} className="context-account scroll-mt-28" key={group.id}>
        <summary>
          <span className="context-account__index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
          <span className="context-account__identity">
            <strong>{group.name}</strong>
            <span>COP · {group.has_wallets ? `${group.destinations.length} ${group.destinations.length === 1 ? 'bolsillo' : 'bolsillos'}` : group.destinations[0]?.categoryName ?? 'Sin categoría'}{!group.is_active && ' · Inactiva'}</span>
          </span>
          <span className={`context-account__amount${group.available !== null && group.available < 0 ? ' is-negative' : ''}`}>
            <small>{group.partial ? 'Disponible con presupuesto' : 'Disponible presupuestal'}</small>
            <strong>{group.available === null ? 'Sin presupuesto' : money(group.available)}</strong>
          </span>
          <span className="context-chevron" aria-hidden="true" />
        </summary>
        <div className="context-account__body">
          {group.partial && <p className="context-helper">El total incluye solo los destinos con presupuesto del período; los demás se muestran abajo.</p>}
          {group.destinations.length ? (
            <ul className="context-pocket-list">
              {group.destinations.map((destination) => (
                <li id={`destino-${destination.id}`} className="scroll-mt-28" key={destination.id}>
                  <div className="context-pocket__heading">
                    <div><span className="context-label">{destination.isPocket ? 'Bolsillo' : 'Destino'}</span><h3>{destination.name}</h3><p>{destination.categoryName ?? 'Sin categoría asignada'}</p></div>
                    <div className={`context-pocket__amount${destination.available !== null && destination.available < 0 ? ' is-negative' : ''}`}><span className="context-label">Disponible presupuestal</span><strong>{destination.available === null ? 'Sin presupuesto' : money(destination.available)}</strong></div>
                  </div>
                  <p className="context-helper">{!destination.isActive ? 'Destino inactivo' : destination.hasActivity ? 'Con movimientos este mes' : destination.hasBudget ? 'Con presupuesto, sin movimientos' : 'Sin presupuesto ni movimientos este mes'}</p>
                  <dl className="context-facts">
                    <div><dt>Asignado</dt><dd>{money(destination.assigned)}</dd></div>
                    <div><dt>Gastos confirmados</dt><dd>{money(destination.spent)}</dd></div>
                    <div><dt>{destination.rollover < 0 ? 'Déficit anterior' : 'Sobrante anterior'}</dt><dd>{money(destination.rollover)}</dd></div>
                    <div><dt>Rendimiento estimado</dt><dd>{money(destination.yieldAmount)}</dd></div>
                  </dl>
                  {!destination.categoryName && <Link className="context-text-link" href="/transacciones/nueva">Registrar ingreso para asignar categoría →</Link>}
                  {destination.categoryName && !destination.hasBudget && <Link className="context-text-link" href={`/presupuestos/categorias?month=${period}`}>Consultar presupuesto del período →</Link>}
                </li>
              ))}
            </ul>
          ) : <p className="context-helper">Esta cuenta aún no tiene bolsillos. Puedes crearlos desde Administrar cuentas.</p>}
          <Link href={`/cuentas?month=${period}#cuenta-${group.id}`} className="context-text-link">Ver cuenta y configuración →</Link>
        </div>
      </details>
    )
  }

  return (
    <div className="context-account-ledger">
      <p className="context-collection-caption"><span>{relevant.length} {relevant.length === 1 ? 'cuenta con movimientos o asignaciones este mes' : 'cuentas con movimientos o asignaciones este mes'}</span><span>COP · Mes seleccionado</span></p>
      {relevant.map(renderAccount)}
      {!relevant.length && <p className="context-helper py-4">No hay movimientos ni asignaciones nuevas en COP este mes. Puedes consultar las cuentas con saldo heredado o histórico abajo.</p>}
      {quiet.length > 0 && <details className="context-secondary-disclosure context-secondary-disclosure--quiet"><summary><span>Sin actividad este mes · {quiet.length} {quiet.length === 1 ? 'cuenta' : 'cuentas'}</span><span className="context-chevron" aria-hidden="true" /></summary><div>{quiet.map((group, index) => renderAccount(group, relevant.length + index))}</div></details>}
      <p className="context-helper mt-3">Incluye destinos inactivos con histórico. El disponible puede incluir rendimientos estimados; no es un saldo bancario verificado.</p>
    </div>
  )
}
