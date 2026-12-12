import { WorkspacePageHeader } from '@/components/ui/WorkspacePageHeader'
import { createClient } from '@/lib/supabase/server'
import { formatMoney } from '@/lib/finance/currency'
import { deletePortfolioPosition, savePortfolioPosition } from '@/lib/actions/portfolio'
import { todayInBogota } from '@/lib/date-utils'

const assetLabels: Record<string, string> = { stock: 'Acción', etf: 'ETF', crypto: 'Criptoactivo', fixed_income: 'Renta fija', real_estate: 'Inmueble', cash: 'Efectivo', other: 'Otro activo' }
type Position = { id: string; asset_name: string; asset_type: string; broker_name: string; ticker: string | null; quantity: number; cost_basis: number; current_value: number | null; currency_code: string; valued_at: string | null; notes: string | null }

export default async function PortfolioPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const filters = await searchParams
  const supabase = await createClient()
  const { data, error } = await supabase.from('portfolio_positions').select('*').order('broker_name').order('asset_name')
  if (error) throw new Error('Portfolio data could not be loaded')
  const positions = (data ?? []) as Position[]
  const today = todayInBogota()
  const grouped = new Map<string, Position[]>()
  positions.forEach((position) => grouped.set(position.currency_code, [...(grouped.get(position.currency_code) ?? []), position]))

  return <div className="mx-auto max-w-5xl space-y-6">
    <WorkspacePageHeader title="Portafolio de inversiones" description="Reúne tus posiciones de distintos brokers en una vista privada. Los datos de esta primera versión los ingresas y actualizas tú." context="Vista informativa · no conectada a brokers" />
    {filters.error && <p role="alert" className="feedback feedback-error">{filters.error === 'invalid' ? 'Revisa los datos de la posición.' : 'No pudimos guardar ese cambio. Inténtalo de nuevo.'}</p>}
    {filters.saved && <p role="status" className="feedback feedback-success">Posición guardada.</p>}
    <section className="surface-card p-5 sm:p-6">
      <h2 className="font-serif text-2xl text-ledger-text">Agregar posición</h2>
      <p className="mt-1 text-sm leading-6 text-ledger-muted">Registra acciones, ETF, criptoactivos, renta fija y otros activos. La moneda se mantiene separada; no se mezcla con el disponible ni con el presupuesto del dashboard.</p>
      <form action={savePortfolioPosition} className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="text-sm">Activo<input className="input mt-1 w-full" name="asset_name" required maxLength={120} placeholder="Ej. Fondo indexado global" /></label>
        <label className="text-sm">Tipo<select className="input mt-1 w-full" name="asset_type" defaultValue="stock"><option value="stock">Acción</option><option value="etf">ETF</option><option value="crypto">Criptoactivo</option><option value="fixed_income">Renta fija</option><option value="real_estate">Inmueble</option><option value="cash">Efectivo</option><option value="other">Otro</option></select></label>
        <label className="text-sm">Broker o custodio<input className="input mt-1 w-full" name="broker_name" required maxLength={100} placeholder="Ej. Trii, Airtm, Binance" /></label>
        <label className="text-sm">Símbolo (opcional)<input className="input mt-1 w-full" name="ticker" maxLength={24} placeholder="Ej. CSPX" /></label>
        <label className="text-sm">Unidades<input className="input mt-1 w-full" name="quantity" type="number" required min="0.0000000001" step="any" /></label>
        <label className="text-sm">Costo por unidad<input className="input mt-1 w-full" name="cost_basis" type="number" required min="0" step="any" /></label>
        <label className="text-sm">Valor total actual (opcional)<input className="input mt-1 w-full" name="current_value" type="number" min="0" step="any" /><span className="mt-1 block text-xs text-ledger-muted">Ingresa el valor total de la posición, no el precio por unidad.</span></label>
        <label className="text-sm">Moneda<input className="input mt-1 w-full" name="currency_code" required maxLength={5} defaultValue="USD" placeholder="USD, COP, USDC…" /></label>
        <label className="text-sm sm:col-span-2">Nota (opcional)<textarea className="input mt-1 w-full" name="notes" maxLength={500} rows={2} /></label>
        <button className="btn btn-primary sm:col-span-2 sm:justify-self-start">Guardar posición</button>
      </form>
    </section>

    <section aria-labelledby="positions-heading" className="space-y-4">
      <div><h2 id="positions-heading" className="font-serif text-2xl text-ledger-text">Tus posiciones</h2><p className="mt-1 text-sm text-ledger-muted">Costos y valores se resumen por moneda. La variación solo se calcula cuando registras un valor actual.</p></div>
      {!positions.length && <div className="surface-card p-6 text-sm text-ledger-muted">Aún no hay posiciones. Puedes comenzar registrando una manualmente; esta vista no solicita credenciales de tus brokers.</div>}
      {Array.from(grouped.entries()).map(([currency, rows]) => {
        const invested = rows.reduce((sum, item) => sum + item.quantity * item.cost_basis, 0)
        const valuedRows = rows.filter((item) => item.current_value !== null)
        const current = valuedRows.reduce((sum, item) => sum + Number(item.current_value), 0)
        const comparableCost = valuedRows.reduce((sum, item) => sum + item.quantity * item.cost_basis, 0)
        return <div key={currency} className="space-y-3 rounded-2xl border border-ledger-line bg-ledger-canvas/50 p-4 sm:p-5">
          <header className="flex flex-wrap justify-between gap-3"><div><h3 className="text-lg font-semibold text-ledger-text">{currency}</h3><p className="text-sm text-ledger-muted">{rows.length} {rows.length === 1 ? 'posición' : 'posiciones'}</p></div><div className="text-right text-sm"><p>Invertido: <strong>{formatMoney(invested, currency)}</strong></p><p>Valor actualizado: <strong>{valuedRows.length ? formatMoney(current, currency) : 'Sin valoración'}</strong></p>{valuedRows.length > 0 && <p className={current - comparableCost < 0 ? 'text-red-800' : 'text-ledger-green'}>Variación de posiciones valoradas: <strong>{formatMoney(current - comparableCost, currency)}</strong></p>}</div></header>
          <div className="grid gap-3">{rows.map((item) => <article key={item.id} className="rounded-xl border border-ledger-line bg-ledger-paper/80 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h4 className="font-semibold text-ledger-text">{item.asset_name}{item.ticker && <span className="ml-2 text-sm font-normal text-ledger-muted">{item.ticker}</span>}</h4><p className="text-sm text-ledger-muted">{item.broker_name} · {assetLabels[item.asset_type] ?? item.asset_type} · {item.quantity.toLocaleString('es-CO')} unidades</p><p className="mt-1 text-xs text-ledger-muted">Costo unitario {formatMoney(item.cost_basis, currency)} · costo total {formatMoney(item.cost_basis * item.quantity, currency)}</p>{item.current_value !== null && <p className="mt-1 text-sm">Valor actual manual: <strong>{formatMoney(item.current_value, currency)}</strong>{item.valued_at && <span className="ml-2 text-xs text-ledger-muted">Actualizado {new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' }).format(new Date(item.valued_at))}</span>}{item.valued_at && Date.parse(`${today}T00:00:00Z`) - Date.parse(`${item.valued_at.slice(0, 10)}T00:00:00Z`) > 30 * 86_400_000 && <span className="ml-2 rounded-full bg-amber-100 px-2 py-1 text-xs text-amber-900">Valor de más de 30 días</span>}</p>}{item.notes && <p className="mt-2 text-sm text-ledger-muted">{item.notes}</p>}</div><div className="flex gap-2"><details><summary className="btn btn-secondary cursor-pointer">Actualizar</summary><form action={savePortfolioPosition} className="mt-3 grid min-w-64 gap-3 rounded-xl border border-ledger-line bg-ledger-paper p-4 sm:min-w-96 sm:grid-cols-2"><input type="hidden" name="id" value={item.id} /><label className="text-xs">Activo<input className="input mt-1 w-full" name="asset_name" required maxLength={120} defaultValue={item.asset_name} /></label><label className="text-xs">Tipo<select className="input mt-1 w-full" name="asset_type" defaultValue={item.asset_type}><option value="stock">Acción</option><option value="etf">ETF</option><option value="crypto">Criptoactivo</option><option value="fixed_income">Renta fija</option><option value="real_estate">Inmueble</option><option value="cash">Efectivo</option><option value="other">Otro</option></select></label><label className="text-xs">Broker<input className="input mt-1 w-full" name="broker_name" required maxLength={100} defaultValue={item.broker_name} /></label><label className="text-xs">Símbolo<input className="input mt-1 w-full" name="ticker" maxLength={24} defaultValue={item.ticker ?? ''} /></label><label className="text-xs">Unidades<input className="input mt-1 w-full" name="quantity" type="number" required min="0.0000000001" step="any" defaultValue={item.quantity} /></label><label className="text-xs">Costo por unidad<input className="input mt-1 w-full" name="cost_basis" type="number" required min="0" step="any" defaultValue={item.cost_basis} /></label><label className="text-xs">Valor total actual<input className="input mt-1 w-full" name="current_value" type="number" min="0" step="any" defaultValue={item.current_value ?? ''} /></label><label className="text-xs">Moneda<input className="input mt-1 w-full" name="currency_code" required maxLength={5} defaultValue={currency} /></label><label className="text-xs sm:col-span-2">Nota<textarea className="input mt-1 w-full" name="notes" maxLength={500} defaultValue={item.notes ?? ''} rows={2} /></label><button className="btn btn-primary sm:col-span-2">Guardar posición</button></form></details><form action={deletePortfolioPosition}><input type="hidden" name="id" value={item.id} /><button className="btn btn-secondary" aria-label={`Eliminar ${item.asset_name}`}>Eliminar</button></form></div></div>
          </article>)}</div>
        </div>
      })}
    </section>
    <p className="text-xs leading-5 text-ledger-muted">Versión manual de consulta: no sincroniza brokers, no actualiza cotizaciones automáticamente y no ejecuta operaciones. No ingreses contraseñas, claves API ni datos de acceso de terceros. Las posiciones no afectan tus movimientos, cuentas ni presupuestos de PlaENC.</p>
  </div>
}
