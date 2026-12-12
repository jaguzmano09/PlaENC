import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { WorkspacePageHeader } from '@/components/ui/WorkspacePageHeader'
import { PendingSubmitButton } from '@/components/ui/PendingSubmitButton'
import { createShoppingList, createStore, deleteStore, updateStore } from '@/lib/actions/shopping-lists'
import { PriceMemory } from './PriceMemory'
import { ShoppingLists } from './ShoppingLists'

type Store = { id: string; name: string }
type Item = {
  id: string
  list_id: string
  name: string
  quantity: number
  unit: string
  estimated_unit_price: number | null
  actual_unit_price: number | null
  is_checked: boolean
  position: number
  group_name: string | null
}
type List = {
  id: string
  name: string
  store_id: string | null
  status: string
  completed_at: string | null
  created_at: string
  shopping_list_items: Item[]
}
type PriceMemory = { id: string; name: string; name_key: string; store_id: string | null; unit: string; unit_price: number; observed_on: string }

function displayError(value: string) {
  try {
    const decoded = decodeURIComponent(value)
    if (!decoded.includes('Ã') && !decoded.includes('Â')) return decoded
    return decodeURIComponent(escape(decoded))
  } catch {
    return value
  }
}

function displayMessage(value: string) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export default async function MercadoPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string; success_list_id?: string }>
}) {
  const params = await searchParams
  const supabase = await createClient()
  const [{ data: storesData, error: storesError }, { data: listsData, error: listsError }, { data: historyData, error: historyError }, { data: itemNames, error: itemNamesError }] = await Promise.all([
    supabase.from('stores').select('id, name').order('name'),
    supabase.from('shopping_lists')
      .select('id, name, store_id, status, completed_at, created_at, shopping_list_items(*)')
      .order('created_at', { ascending: false }),
    supabase.from('price_history').select('id, name, name_key, store_id, unit, unit_price, observed_on').order('observed_on', { ascending: false }).limit(200),
    supabase.from('shopping_list_items').select('name, name_key, shopping_lists!inner(status, completed_at)').eq('shopping_lists.status', 'completada').order('name'),
  ])
  if (storesError || listsError || historyError || itemNamesError) throw new Error('Shopping lists could not be loaded')
  const stores = (storesData ?? []) as Store[]
  const lists = (listsData ?? []) as unknown as List[]
  const history = (historyData ?? []) as PriceMemory[]
  const itemSuggestions = Array.from(new Map((itemNames ?? []).map((item) => [item.name_key, item.name])).values())

  return (
    <div className="max-w-6xl">
      <WorkspacePageHeader guide={["Crea una lista y añade los productos. Al comprar, marca los que llevas y ajusta cantidades y precios.","Antes de consolidar, compara el total seleccionado con el recibo y revisa el destino del gasto."]} title="Lista de mercado" description="Organiza lo que necesitas, sigue el total mientras compras y guarda precios reales para la próxima vez." actions={<Link href="#nueva-lista" className="btn btn-primary">Nueva lista</Link>} />
      {params.error && (
        <p role="alert" className="feedback feedback-error mt-4">{displayError(params.error)}</p>
      )}

      <section id="nueva-lista" className="surface-card mt-6 p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="font-serif text-xl text-ledger-text">Crea una lista</h2>
          <p className="mt-1 text-sm text-ledger-muted">Puedes asignarle una tienda ahora o elegirla después.</p>
        </div>
        <form action={createShoppingList} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_13rem_auto] sm:items-end">
          <label className="text-xs font-medium text-ledger-muted">
            Nombre de la lista
            <input name="name" placeholder="Compra semanal" required maxLength={100} className="input mt-1 w-full" />
          </label>
          <label className="text-xs font-medium text-ledger-muted">
            Tienda
            <select name="store_id" defaultValue="" className="input mt-1 w-full">
              <option value="">Sin tienda</option>
              {stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
            </select>
          </label>
          <PendingSubmitButton pendingLabel="Creando..." className="btn btn-primary w-full sm:w-auto">Crear lista</PendingSubmitButton>
        </form>
      </section>

      <ShoppingLists
        lists={lists}
        stores={stores}
        itemSuggestions={itemSuggestions}
        itemSuccess={params.success ? displayMessage(params.success) : undefined}
        itemSuccessListId={params.success_list_id}
      />

      <PriceMemory entries={history} stores={stores} activeLists={lists.filter((list) => list.status === 'activa').map((list) => ({ id: list.id, name: list.name }))} />

      <details className="surface-card mt-6 p-4 sm:p-5">
        <summary className="cursor-pointer rounded-md font-serif text-lg text-ledger-text focus:outline-none focus:ring-2 focus:ring-ledger-green/30">Tiendas y configuración</summary>
        <p className="mt-2 text-sm leading-6 text-ledger-muted">Agrega, edita o elimina tiendas. Si eliminas una tienda, las listas relacionadas quedarán sin tienda.</p>
        <form action={createStore} className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <label className="text-xs font-medium text-ledger-muted">
            Nombre de la tienda
            <input name="name" placeholder="Ej. Éxito" required maxLength={80} className="input mt-1 w-full" />
          </label>
          <PendingSubmitButton pendingLabel="Agregando..." className="btn btn-primary w-full sm:w-auto sm:self-end">Agregar tienda</PendingSubmitButton>
        </form>
        <div className="mt-4 divide-y divide-ledger-line/80">
          {stores.map((store) => (
            <div key={store.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-end">
              <form action={updateStore} className="grid flex-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <input type="hidden" name="id" value={store.id} />
                <label className="text-xs font-medium text-ledger-muted">
                  Tienda
                  <input name="name" defaultValue={store.name} required maxLength={80} className="input mt-1 w-full" />
                </label>
                <PendingSubmitButton pendingLabel="Guardando..." className="btn btn-secondary btn-sm w-full sm:w-auto">Guardar</PendingSubmitButton>
              </form>
              <form action={deleteStore}>
                <input type="hidden" name="id" value={store.id} />
                <PendingSubmitButton pendingLabel="Eliminando..." className="btn-link btn-sm text-red-700">Eliminar</PendingSubmitButton>
              </form>
            </div>
          ))}
          {!stores.length && <p className="py-3 text-sm text-ledger-muted">Aún no has agregado tiendas.</p>}
        </div>
      </details>
    </div>
  )
}
