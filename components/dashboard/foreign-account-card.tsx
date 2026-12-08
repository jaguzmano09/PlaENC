import { formatMoney } from '@/lib/finance/currency'

type ForeignAccountCardProps = {
  id: string
  name: string
  currencyCode: string
  categoryName?: string | null
  isActive: boolean
  balance: number
  rate?: { rateToCop: number; rateDate: string } | null
  pockets?: { id: string; name: string }[]
}

function formatCOP(value: number) {
  return value.toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
}

export function ForeignAccountCard({ id, name, currencyCode, categoryName, isActive, balance, rate, pockets = [] }: ForeignAccountCardProps) {
  return (
    <li id={`cuenta-extranjera-${id}`} className="origin-dashboard__foreign-row scroll-mt-28">
      <div className="foreign-account__heading"><strong>{name}</strong><span className="foreign-account__currency">{currencyCode}</span></div>
      <p className="foreign-account__context">
        <span className="foreign-account__category">Categoría: {categoryName ?? 'Sin categoría asignada'}</span>
        {!isActive && <span className="foreign-account__status">Inactiva</span>}
      </p>
      <div className="foreign-account__native"><small>Resultado del período · moneda original</small><strong>{formatMoney(balance, currencyCode)}</strong></div>
      <div className="foreign-account__reference"><small>Equivalente estimado en COP</small><strong>{rate ? formatCOP(balance * rate.rateToCop) : 'Sin tasa disponible'}</strong></div>
      <p className="foreign-account__rate">{rate ? <>1 {currencyCode} = {formatCOP(rate.rateToCop)} · Referencia del {rate.rateDate}</> : 'No se incluye una conversión a COP sin tasa de referencia.'}</p>
      {pockets.length > 0 && <div className="foreign-account__pockets"><span>Bolsillos de esta cuenta</span><ul>{pockets.map((pocket) => <li id={`destino-extranjero-${pocket.id}`} className="scroll-mt-28" key={pocket.id}>{pocket.name}</li>)}</ul></div>}
    </li>
  )
}
