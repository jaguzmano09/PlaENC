'use client'

import { useMemo, useState } from 'react'
import { addShoppingListItem } from '@/lib/actions/shopping-lists'

type Store = { id: string; name: string }
type ListOption = { id: string; name: string }
type PriceMemoryEntry = {
  id: string
  name: string
  name_key: string
  store_id: string | null
  unit: string
  unit_price: number
  observed_on: string
}

const ALL_STORES = '__all__'
const NO_STORE = '__none__'
const priceFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 2,
})

function formatPrice(value: number) {
  return priceFormatter.format(value)
}

function formatObservedDate(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return value
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' }).format(new Date(year, month - 1, day))
}

export function PriceMemory({
  entries,
  stores,
  activeLists,
}: {
  entries: PriceMemoryEntry[]
  stores: Store[]
  activeLists: ListOption[]
}) {
  const [selectedStore, setSelectedStore] = useState(ALL_STORES)
  const [selectedListId, setSelectedListId] = useState(activeLists[0]?.id ?? '')
  const [query, setQuery] = useState('')
  const [visibleCount, setVisibleCount] = useState(12)

  const productGroups = useMemo(() => {
    const grouped = new Map<string, PriceMemoryEntry[]>()
    for (const entry of entries) {
      const key = `${entry.name_key}|${entry.unit}|${entry.store_id ?? NO_STORE}`
      grouped.set(key, [...(grouped.get(key) ?? []), entry])
    }
    return Array.from(grouped.entries())
      .map(([key, values]) => ({
        key,
        entries: values.sort((a, b) => b.observed_on.localeCompare(a.observed_on)),
      }))
      .sort((a, b) => b.entries[0].observed_on.localeCompare(a.entries[0].observed_on))
  }, [entries])

  const storesWithHistory = useMemo(
    () => stores.filter((store) => entries.some((entry) => entry.store_id === store.id)),
    [entries, stores],
  )
  const hasEntriesWithoutStore = entries.some((entry) => entry.store_id === null)
  const filteredGroups = productGroups.filter(({ entries: history }) => {
    const latest = history[0]
    const matchesStore = selectedStore === ALL_STORES
      || (selectedStore === NO_STORE ? latest.store_id === null : latest.store_id === selectedStore)
    const matchesQuery = !query.trim()
      || latest.name.toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es'))
    return matchesStore && matchesQuery
  })
  const visibleGroups = filteredGroups.slice(0, visibleCount)
  const selectedList = activeLists.find((list) => list.id === selectedListId) ?? activeLists[0]

  return (
    <section aria-labelledby="price-memory-title" className="surface-card mt-8 overflow-hidden">
      <header className="border-b border-ledger-line px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="price-memory-title" className="font-serif text-2xl tracking-tight text-ledger-text">Memoria de precios</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-ledger-muted">
              Cada compra confirmada guarda sus precios. Reutiliza el último como estimado para tu próxima lista.
            </p>
          </div>
          <p className="text-xs font-medium text-ledger-muted">{productGroups.length} productos · {entries.length} observaciones recientes</p>
        </div>
      </header>

      <div className="p-4 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(12rem,1fr)_minmax(10rem,0.7fr)_minmax(12rem,0.8fr)]">
          <label className="text-xs font-medium text-ledger-muted">
            Buscar producto
            <input
              type="search"
              value={query}
              onChange={(event) => { setQuery(event.target.value); setVisibleCount(12) }}
              className="input mt-1 w-full"
              placeholder="Ej. arroz"
            />
          </label>
          <label className="text-xs font-medium text-ledger-muted">
            Tienda
            <select value={selectedStore} onChange={(event) => setSelectedStore(event.target.value)} className="input mt-1 w-full">
              <option value={ALL_STORES}>Todas las tiendas</option>
              {storesWithHistory.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
              {hasEntriesWithoutStore && <option value={NO_STORE}>Sin tienda</option>}
            </select>
          </label>
          <label className="text-xs font-medium text-ledger-muted">
            Agregar estimados a
            <select
              value={selectedList?.id ?? ''}
              onChange={(event) => setSelectedListId(event.target.value)}
              className="input mt-1 w-full"
              disabled={!activeLists.length}
            >
              {!activeLists.length && <option value="">No hay listas activas</option>}
              {activeLists.map((list) => <option key={list.id} value={list.id}>{list.name}</option>)}
            </select>
          </label>
        </div>

        {!activeLists.length && entries.length > 0 && (
          <p className="feedback feedback-warning mt-3">Crea una lista activa para reutilizar estos precios como estimados.</p>
        )}

        {visibleGroups.length > 0 ? (
          <div className="mt-5 divide-y divide-ledger-line/80">
            {visibleGroups.map(({ key, entries: history }) => {
              const latest = history[0]
              const previous = history[1]
              const change = previous ? latest.unit_price - previous.unit_price : null
              const storeName = stores.find((store) => store.id === latest.store_id)?.name ?? 'Sin tienda'
              return (
                <article key={key} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                    <div className="min-w-0">
                      <h3 className="break-words text-base font-semibold text-ledger-text">{latest.name}</h3>
                      <p className="mt-1 text-sm text-ledger-muted">{storeName} · por {latest.unit}</p>
                      <p className="mt-1 text-xs text-ledger-muted">Último precio observado · {formatObservedDate(latest.observed_on)}</p>
                    </div>
                    <p className="shrink-0 font-semibold tabular-nums text-ledger-green">{formatPrice(latest.unit_price)}</p>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                    {change !== null && (
                      <p className={`text-xs font-medium ${change > 0 ? 'text-red-700' : change < 0 ? 'text-ledger-green' : 'text-ledger-muted'}`}>
                        {change > 0 ? 'Subió' : change < 0 ? 'Bajó' : 'Sin cambio'}
                        {change !== 0 && ` ${formatPrice(Math.abs(change))}`} frente a la observación anterior
                      </p>
                    )}
                    {selectedList && (
                      <form action={addShoppingListItem}>
                        <input type="hidden" name="list_id" value={selectedList.id} />
                        <input type="hidden" name="name" value={latest.name} />
                        <input type="hidden" name="quantity" value="1" />
                        <input type="hidden" name="unit" value={latest.unit} />
                        <input type="hidden" name="estimated_unit_price" value={latest.unit_price} />
                        <button type="submit" className="btn btn-secondary btn-sm">Agregar como estimado</button>
                      </form>
                    )}
                    {history.length > 1 && (
                      <details className="text-sm">
                        <summary className="cursor-pointer rounded-md px-1 py-1 text-ledger-muted underline decoration-ledger-line underline-offset-4 hover:text-ledger-text focus:outline-none focus:ring-2 focus:ring-ledger-green/30">
                          Ver {history.length - 1} {history.length === 2 ? 'precio anterior' : 'precios anteriores'}
                        </summary>
                        <ul className="mt-2 space-y-2 pl-4">
                          {history.slice(1).map((entry) => (
                            <li key={entry.id} className="flex flex-wrap justify-between gap-x-4 text-xs text-ledger-muted">
                              <span>{formatObservedDate(entry.observed_on)}</span>
                              <span className="font-medium tabular-nums text-ledger-text">{formatPrice(entry.unit_price)}</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>
                  {selectedList && <p className="mt-2 text-xs text-ledger-muted">Se agregará a «{selectedList.name}» con el precio de {storeName} como estimado. Podrás editarlo antes de comprar.</p>}
                </article>
              )
            })}
          </div>
        ) : (
          <p className="feedback mt-4 border-ledger-line bg-ledger-paper/60 text-ledger-muted">
            {entries.length === 0
              ? 'Aún no hay precios guardados. Al confirmar una compra, sus precios reales quedarán aquí para futuras listas.'
              : 'No hay productos que coincidan con estos filtros.'}
          </p>
        )}

        {filteredGroups.length > visibleCount && (
          <button type="button" onClick={() => setVisibleCount((count) => count + 12)} className="btn btn-secondary mt-5 w-full sm:w-auto">
            Mostrar más productos
          </button>
        )}
      </div>
    </section>
  )
}
