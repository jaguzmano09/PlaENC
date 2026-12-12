'use client'

import { useState } from 'react'
import { PendingSubmitButton } from '@/components/ui/PendingSubmitButton'
import {
  addShoppingListItem,
  completeShoppingList,
  deleteShoppingList,
  deleteShoppingListItem,
  duplicateShoppingList,
  reopenShoppingList,
  createShoppingPurchaseDraft,
  updateShoppingList,
  updateShoppingListItem,
  saveShoppingItemPrice,
  toggleShoppingListItem,
} from '@/lib/actions/shopping-lists'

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
  group_name?: string | null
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

const units = ['und', 'kg', 'g', 'lb', 'l', 'ml']
const money = (value: number | null) => value == null ? '—' : value.toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })

export function ShoppingLists({
  lists,
  stores,
  itemSuggestions,
  itemSuccess,
  itemSuccessListId,
}: {
  lists: List[]
  stores: Store[]
  itemSuggestions: string[]
  itemSuccess?: string
  itemSuccessListId?: string
}) {
  const [open, setOpen] = useState<string | null>(() =>
    lists.find((list) => list.id === itemSuccessListId)?.id
      ?? lists.find((list) => list.status === 'activa')?.id
      ?? null,
  )
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set())
  const [checkedOverrides, setCheckedOverrides] = useState<Record<string, boolean>>({})
  const [priceOverrides, setPriceOverrides] = useState<Record<string, number | null>>({})
  const [estimateOverrides, setEstimateOverrides] = useState<Record<string, number | null>>({})
  const [quantityOverrides, setQuantityOverrides] = useState<Record<string, number>>({})
  const [dirtyItems, setDirtyItems] = useState<Record<string, boolean>>({})
  const [pendingToggleIds, setPendingToggleIds] = useState<Set<string>>(new Set())
  const [toggleErrors, setToggleErrors] = useState<Record<string, string>>({})
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('activa')
  const [storeFilter, setStoreFilter] = useState('todas')
  const [dateFilter, setDateFilter] = useState('')
  const [selectedForPurchase, setSelectedForPurchase] = useState<Set<string>>(new Set())
  const activeListCount = lists.filter((list) => list.status === 'activa').length
  const completedListCount = lists.filter((list) => list.status === 'completada').length
  const filteredLists = lists.filter((list) => {
    const matchesName = list.name.toLocaleLowerCase('es').includes(query.toLocaleLowerCase('es')) || list.shopping_list_items.some((item) => item.name.toLocaleLowerCase('es').includes(query.toLocaleLowerCase('es')))
    const filterDate = list.status === 'completada' ? list.completed_at : list.created_at
    return matchesName && (statusFilter === 'todas' || list.status === statusFilter) && (storeFilter === 'todas' || list.store_id === storeFilter) && (!dateFilter || filterDate?.slice(0, 10) === dateFilter)
  })

  function isItemChecked(item: Item) {
    return checkedOverrides[item.id] ?? item.is_checked
  }

  function toggleItem(item: Item) {
    if (pendingToggleIds.has(item.id)) return
    const nextChecked = !isItemChecked(item)
    setCheckedOverrides((current) => ({ ...current, [item.id]: nextChecked }))
    setToggleErrors((current) => {
      const next = { ...current }
      delete next[item.id]
      return next
    })
    setPendingToggleIds((current) => new Set(current).add(item.id))
    const formData = new FormData()
    formData.set('id', item.id)
    formData.set('is_checked', String(nextChecked))
    toggleShoppingListItem(formData)
      .then((result) => {
        if (result?.error) {
          setCheckedOverrides((current) => ({ ...current, [item.id]: !nextChecked }))
          setToggleErrors((current) => ({ ...current, [item.id]: result.error ?? 'No pudimos actualizar el artículo. Inténtalo de nuevo.' }))
        }
      })
      .catch(() => {
        setCheckedOverrides((current) => ({ ...current, [item.id]: !nextChecked }))
        setToggleErrors((current) => ({ ...current, [item.id]: 'No pudimos actualizar el artículo. Revisa tu conexión e inténtalo de nuevo.' }))
      })
      .finally(() => {
        setPendingToggleIds((current) => {
          const next = new Set(current)
          next.delete(item.id)
          return next
        })
      })
  }

  function updateDirtyState(item: Item, form: HTMLFormElement | null) {
    if (!form) return
    const value = (name: string) => String(new FormData(form).get(name) ?? '')
    const dirty =
      value('name') !== item.name ||
      value('quantity') !== String(item.quantity) ||
      value('unit') !== item.unit ||
      value('group_name') !== (item.group_name ?? '') ||
      value('estimated_unit_price') !== (item.estimated_unit_price == null ? '' : String(item.estimated_unit_price)) ||
      value('actual_unit_price') !== (item.actual_unit_price == null ? '' : String(item.actual_unit_price))
    setDirtyItems((current) => ({ ...current, [item.id]: dirty }))
  }

  return (
    <section aria-labelledby="shopping-lists-title" className="mt-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="shopping-lists-title" className="font-serif text-2xl tracking-tight text-ledger-text">Tus listas</h2>
          <p className="mt-1 text-sm text-ledger-muted">Marca lo que vas encontrando y sigue cuánto llevas en el carrito.</p>
        </div>
        <p className="text-xs font-medium text-ledger-muted">{filteredLists.length} {filteredLists.length === 1 ? 'lista visible' : 'listas visibles'}</p>
      </header>

      <div role="group" aria-label="Filtrar listas por estado" className="mt-4 flex gap-1 overflow-x-auto border-b border-ledger-line">
        {[
          { id: 'activa', label: 'Activas', count: activeListCount },
          { id: 'completada', label: 'Archivadas', count: completedListCount },
          { id: 'todas', label: 'Todas', count: lists.length },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={statusFilter === tab.id}
            onClick={() => setStatusFilter(tab.id)}
            className={`min-h-11 shrink-0 border-b-2 px-3 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-ledger-green/30 ${statusFilter === tab.id ? 'border-ledger-green text-ledger-green' : 'border-transparent text-ledger-muted hover:text-ledger-text'}`}
          >
            {tab.label} <span className="ml-1 tabular-nums">{tab.count}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} className="input" placeholder="Buscar lista o artículo" aria-label="Buscar listas o artículos" />
        <select value={storeFilter} onChange={(event) => setStoreFilter(event.target.value)} className="input" aria-label="Filtrar por tienda"><option value="todas">Todas las tiendas</option>{stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}</select>
        <input type="date" lang="es-CO" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)} className="input" aria-label="Filtrar por fecha: creación para activas y finalización para completadas" />
      </div>
      {lists.some((list) => list.status === 'activa' && selectedForPurchase.has(list.id)) && (() => {
        const selectedLists = lists.filter((list) => list.status === 'activa' && selectedForPurchase.has(list.id))
        const selectedHasUnsavedChanges = selectedLists.some((list) => list.shopping_list_items.some((item) => dirtyItems[item.id]))
        const selectedItems = selectedLists.flatMap((list) => list.shopping_list_items).filter(isItemChecked)
        const priceFor = (item: Item) => Object.prototype.hasOwnProperty.call(priceOverrides, item.id) ? priceOverrides[item.id] : item.actual_unit_price
        const quantityFor = (item: Item) => quantityOverrides[item.id] ?? item.quantity
        const missingPrices = selectedItems.filter((item) => priceFor(item) == null)
        const purchaseTotal = selectedItems.reduce((sum, item) => sum + quantityFor(item) * (priceFor(item) ?? 0), 0)
        const canPrepare = selectedItems.length > 0 && missingPrices.length === 0 && purchaseTotal > 0 && !selectedHasUnsavedChanges && pendingToggleIds.size === 0
        return <form action={createShoppingPurchaseDraft} className="market-checkout mt-4" aria-label="Compra consolidada">
          <div><h3>Compra consolidada</h3><p>{selectedItems.length} {selectedItems.length === 1 ? 'artículo marcado' : 'artículos marcados'} en {selectedLists.length} {selectedLists.length === 1 ? 'lista' : 'listas'}</p></div>
          <strong className="market-checkout__total">{money(purchaseTotal)}</strong>
          {missingPrices.length > 0 && <p role="status" className="market-checkout__notice">Falta guardar el precio real de {missingPrices.length} {missingPrices.length === 1 ? 'artículo' : 'artículos'}. La compra incluirá todos los marcados; ninguno quedará fuera.</p>}
          {selectedItems.length === 0 && <p role="status" className="market-checkout__notice">Marca al menos un artículo de las listas incluidas.</p>}
          {selectedItems.length > 0 && missingPrices.length === 0 && purchaseTotal <= 0 && <p role="status" className="market-checkout__notice">El total de la compra debe ser mayor que cero.</p>}
          {selectedHasUnsavedChanges && <p role="status" className="market-checkout__notice">El total incluye cambios aún sin guardar. Guárdalos antes de continuar.</p>}
          <details className="market-checkout__review"><summary>Revisar artículos incluidos</summary><ul>{selectedItems.map((item) => <li key={item.id}><span>{item.name} · {quantityFor(item)} {item.unit}</span><strong>{priceFor(item) == null ? 'Sin precio real' : money(quantityFor(item) * (priceFor(item) ?? 0))}</strong></li>)}</ul></details>
          {selectedLists.map((list) => <input key={list.id} type="hidden" name="list_id" value={list.id} />)}
          <PendingSubmitButton pendingLabel="Preparando compra..." disabled={!canPrepare} className="btn btn-primary market-checkout__action">Revisar y registrar gasto</PendingSubmitButton>
        </form>
      })()}
      <div className="mt-4 space-y-3">
      {filteredLists.map((list) => {
        const quantityFor = (item: Item) => quantityOverrides[item.id] ?? item.quantity
        const priceFor = (item: Item) => Object.prototype.hasOwnProperty.call(priceOverrides, item.id) ? priceOverrides[item.id] : item.actual_unit_price
        const estimateFor = (item: Item) => Object.prototype.hasOwnProperty.call(estimateOverrides, item.id) ? estimateOverrides[item.id] : item.estimated_unit_price
        const estimated = list.shopping_list_items.reduce((sum, i) => sum + (estimateFor(i) ?? 0) * quantityFor(i), 0)
        const checked = list.shopping_list_items.filter((i) => isItemChecked(i))
        const realTotal = checked.reduce((sum, i) => sum + (priceFor(i) ?? 0) * quantityFor(i), 0)
        const estimateForUnpriced = checked.reduce((sum, i) => sum + (priceFor(i) == null ? (estimateFor(i) ?? 0) * quantityFor(i) : 0), 0)
        const remainingEstimate = list.shopping_list_items.filter((item) => !isItemChecked(item)).reduce((sum, item) => sum + (estimateFor(item) ?? 0) * quantityFor(item), 0)
        const unpricedChecked = checked.filter((item) => priceFor(item) == null && estimateFor(item) == null).length
        const unpricedRemaining = list.shopping_list_items.filter((item) => !isItemChecked(item) && estimateFor(item) == null).length
        const store = stores.find((s) => s.id === list.store_id)?.name
        const isOpen = open === list.id
        const hasUnsavedItems = list.shopping_list_items.some((item) => dirtyItems[item.id])

        return (
          <section key={list.id} className="surface-card overflow-hidden">
            <div className="flex items-center gap-3 p-4 sm:p-5">
              {list.status === 'activa' && <label className="market-list__selection"><input type="checkbox" checked={selectedForPurchase.has(list.id)} onChange={() => setSelectedForPurchase((current) => { const next = new Set(current); if (next.has(list.id)) next.delete(list.id); else next.add(list.id); return next })} /><span>Registrar</span><span className="sr-only">{list.name}</span></label>}
              <button type="button" onClick={() => setOpen(isOpen ? null : list.id)} aria-expanded={isOpen} className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-green/40">
                <span className="min-w-0">
                  <span className="block truncate font-serif text-xl text-ledger-text">{list.name}</span>
                  <span className="mt-1 block text-xs text-ledger-muted">{store ?? 'Sin tienda'} · {list.status === 'activa' ? 'Activa' : 'Archivada'}</span>
                </span>
                <span className="row-span-2 text-right">
                  <span className="block font-semibold tabular-nums text-ledger-text">{money(realTotal + estimateForUnpriced)}</span>
                  <span className="mt-1 block text-xs text-ledger-muted">{checked.length} de {list.shopping_list_items.length} en carrito</span>
                </span>
                <span className="col-span-full h-1 overflow-hidden rounded-full bg-ledger-line" role="progressbar" aria-label={`Artículos marcados en ${list.name}`} aria-valuemin={0} aria-valuemax={Math.max(list.shopping_list_items.length, 1)} aria-valuenow={checked.length}>
                  <span className="block h-full rounded-full bg-ledger-green" style={{ width: `${list.shopping_list_items.length ? (checked.length / list.shopping_list_items.length) * 100 : 0}%` }} />
                </span>
              </button>
              <svg aria-hidden="true" className="h-4 w-4 shrink-0 text-ledger-muted" viewBox="0 0 16 16" fill="none">
                <path d="M3 8h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                {!isOpen && <path d="M8 3v10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />}
              </svg>
            </div>
            {isOpen && (
              <div className="space-y-6 border-t border-black/10 bg-white/40 p-4 sm:p-6">
                <div className="sticky top-2 z-10 -mx-4 -mt-4 border-b border-ledger-line bg-ledger-paper px-4 py-3 sm:-mx-6 sm:-mt-6 sm:px-6" aria-live="polite">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div><p className="text-xs font-medium text-ledger-muted">Total en el carrito · {checked.length} de {list.shopping_list_items.length} artículos</p><p className="text-2xl font-semibold tabular-nums text-ledger-green">{money(realTotal + estimateForUnpriced)}</p></div>
                    <div className="text-sm text-ledger-muted">Falta por marcar: <strong className="font-semibold text-ledger-text">{money(remainingEstimate)}</strong>{unpricedRemaining > 0 && <span className="block text-xs">{unpricedRemaining} {unpricedRemaining === 1 ? 'artículo sin estimación' : 'artículos sin estimación'}</span>}</div>
                  </div>
                  {(estimateForUnpriced > 0 || unpricedChecked > 0 || Object.keys(priceOverrides).length > 0 || Object.keys(estimateOverrides).length > 0) && <p className="mt-1 text-xs text-ledger-muted">Incluye precios estimados cuando falta el real. Los precios editados aquí se reflejan al instante; guarda el artículo para conservarlos.{unpricedChecked > 0 ? ` ${unpricedChecked} artículos marcados aún no tienen precio.` : ''}</p>}
                </div>
                {list.status === 'activa' ? <div className="flex flex-col gap-3 rounded-xl border border-black/5 bg-ledger-paper/60 p-4 sm:flex-row sm:items-end">
                  <form action={updateShoppingList} className="grid flex-1 gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_auto] sm:items-end">
                    <input type="hidden" name="id" value={list.id} />
                    <label className="flex-1 text-xs text-ledger-muted">
                      Nombre de la lista
                      <input name="name" defaultValue={list.name} required className="input mt-1 w-full" />
                    </label>
                    <label className="text-xs text-ledger-muted">
                      Tienda
                      <select name="store_id" defaultValue={list.store_id ?? ''} className="input mt-1 w-40">
                        <option value="">Sin tienda</option>
                        {stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
                      </select>
                    </label>
                    <PendingSubmitButton pendingLabel="Guardando..." className="btn btn-secondary btn-sm">Guardar lista</PendingSubmitButton>
                  </form>
                  <form action={deleteShoppingList} className="sm:pb-0.5">
                    <input type="hidden" name="id" value={list.id} />
                    <PendingSubmitButton pendingLabel="Eliminando..." className="btn-link btn-sm text-red-700">Eliminar lista</PendingSubmitButton>
                  </form>
                </div> : <p className="rounded-xl border border-black/5 bg-ledger-paper/60 p-4 text-sm text-ledger-muted">Esta lista está archivada y su historial está protegido. Reábrela si necesitas editarla.</p>}
                <div className="grid grid-cols-3 divide-x divide-ledger-line border-y border-ledger-line py-3 text-center">
                  <div className="px-2"><p className="text-xs text-ledger-muted">Estimado total</p><strong className="mt-1 block text-sm tabular-nums text-ledger-text sm:text-base">{money(estimated)}</strong></div>
                  <div className="px-2"><p className="text-xs text-ledger-muted">Precio real marcado</p><strong className="mt-1 block text-sm tabular-nums text-ledger-text sm:text-base">{money(realTotal)}</strong></div>
                  <div className="px-2"><p className="text-xs text-ledger-muted">Estimado marcado</p><strong className="mt-1 block text-sm tabular-nums text-ledger-text sm:text-base">{money(estimateForUnpriced)}</strong></div>
                </div>
                <div className="space-y-2">
                  {[...list.shopping_list_items].sort((a, b) => a.position - b.position).map((item) => {
                    const checkedState = isItemChecked(item)
                    const expanded = expandedItems.has(item.id)
                    if (list.status === 'completada') return (
                      <div key={item.id} className={`rounded-xl border p-3 transition-colors duration-200 motion-reduce:transition-none ${item.is_checked ? 'border-ledger-green/30 bg-ledger-green/5' : 'border-black/10 bg-white/70'}`}>
                        <div className="flex items-center gap-3">
                          <span aria-label={item.is_checked ? 'Artículo marcado' : 'Artículo sin marcar'} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-black/20 bg-white text-sm">{item.is_checked ? '✓' : '—'}</span>
                          <button type="button" onClick={() => setExpandedItems((current) => { const next = new Set(current); if (next.has(item.id)) next.delete(item.id); else next.add(item.id); return next })} aria-expanded={expanded} className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left">
                            <span className={`truncate text-base font-medium ${item.is_checked ? 'text-ledger-muted line-through' : 'text-ledger-text'}`}>{item.name}</span>
                            <span className="shrink-0 text-xs text-ledger-muted">{expanded ? 'Ocultar' : 'Detalles'}</span>
                          </button>
                        </div>
                        {expanded && <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-black/5 pt-3 text-sm"><div><dt className="text-xs text-ledger-muted">Cantidad</dt><dd>{item.quantity} {item.unit}</dd></div><div><dt className="text-xs text-ledger-muted">Grupo</dt><dd>{item.group_name || 'Sin grupo'}</dd></div><div><dt className="text-xs text-ledger-muted">Precio estimado</dt><dd>{money(item.estimated_unit_price)}</dd></div><div><dt className="text-xs text-ledger-muted">Precio real</dt><dd>{money(item.actual_unit_price)}</dd></div></dl>}
                      </div>
                    )
                    return (
                    <form key={item.id} action={updateShoppingListItem} className={`rounded-xl border p-3 transition-colors duration-200 motion-reduce:transition-none ${checkedState ? 'border-ledger-green/30 bg-ledger-green/5' : 'border-black/10 bg-white/70'}`}>
                      <input type="hidden" name="id" value={item.id} />
                      <input type="hidden" name="is_checked" value={checkedState ? 'true' : 'false'} />
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => toggleItem(item)}
                          disabled={pendingToggleIds.has(item.id)}
                          aria-pressed={checkedState}
                          aria-busy={pendingToggleIds.has(item.id) || undefined}
                          className={`mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-lg border text-sm transition-[transform,background-color,border-color] duration-150 active:scale-95 motion-reduce:transition-none motion-reduce:transform-none disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-green/40 ${checkedState ? 'border-ledger-green bg-ledger-green text-white' : 'border-black/20 bg-white text-ledger-green'}`}
                          aria-label={checkedState ? 'Desmarcar artículo' : 'Marcar artículo'}
                        >
                          <svg aria-hidden="true" className={`h-5 w-5 transition-[transform,opacity] duration-150 motion-reduce:transition-none ${checkedState ? 'scale-100 opacity-100' : 'scale-75 opacity-0'}`} viewBox="0 0 24 24" fill="none">
                            <path d="m5 12 4.5 4.5L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </button>
                        <button type="button" onClick={() => setExpandedItems((current) => {
                          const next = new Set(current)
                          if (next.has(item.id)) next.delete(item.id)
                          else next.add(item.id)
                          return next
                        })} className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left">
                          <span className={`truncate text-base font-medium ${checkedState ? 'text-ledger-muted line-through' : 'text-ledger-text'}`}>{item.name}</span>
                          <span className="shrink-0 text-xs text-ledger-muted">{expanded ? 'Ocultar' : 'Editar'}</span>
                        </button>
                      </div>
                      <div className="market-item__price-row">
                        <label>Precio real · {item.unit}<input name="actual_unit_price" type="number" min="0" step="0.01" inputMode="decimal" placeholder="Sin precio" defaultValue={item.actual_unit_price ?? ''} onChange={(event) => { setPriceOverrides((current) => ({ ...current, [item.id]: event.target.value === '' ? null : Number(event.target.value) })); if (expanded) updateDirtyState(item, event.currentTarget.form); else setDirtyItems((current) => ({ ...current, [item.id]: event.target.value !== (item.actual_unit_price == null ? '' : String(item.actual_unit_price)) })) }} className="input mt-1 w-full" /></label>
                        <span className="market-item__subtotal">{priceFor(item) === null ? 'Falta precio real' : `Subtotal ${money(quantityFor(item) * (priceFor(item) ?? 0))}`}</span>
                        {!expanded && <PendingSubmitButton pendingLabel="Guardando..." formAction={saveShoppingItemPrice} disabled={!dirtyItems[item.id]} className="btn btn-secondary btn-sm">Guardar precio</PendingSubmitButton>}
                      </div>
                      {toggleErrors[item.id] && <p role="alert" className="mt-3 text-sm text-red-700">{toggleErrors[item.id]}</p>}
                      {expanded && <div className="mt-3 border-t border-black/5 pt-3">
                        <label className="block text-xs font-medium text-ledger-muted">Artículo<input name="name" list="shopping-item-suggestions" defaultValue={item.name} onChange={(event) => updateDirtyState(item, event.currentTarget.form)} className="input mt-1 w-full text-base" /></label>
                        <label className="mt-3 block text-xs text-ledger-muted">Grupo libre <input name="group_name" defaultValue={item.group_name ?? ''} onChange={(event) => updateDirtyState(item, event.currentTarget.form)} placeholder="Ej. Despensa" className="input mt-1 w-full" /></label>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                        <label className="text-xs text-ledger-muted">Cantidad<input name="quantity" type="number" min="0.001" step="0.001" defaultValue={item.quantity} onChange={(event) => { setQuantityOverrides((current) => ({ ...current, [item.id]: Number(event.target.value) || 0 })); updateDirtyState(item, event.currentTarget.form) }} className="input mt-1 w-full" /></label>
                        <label className="text-xs text-ledger-muted">Unidad<select name="unit" defaultValue={item.unit} onChange={(event) => updateDirtyState(item, event.currentTarget.form)} className="input mt-1 w-full">{units.map((unit) => <option key={unit}>{unit}</option>)}</select></label>
                        <label className="text-xs text-ledger-muted">Precio estimado<input name="estimated_unit_price" type="number" min="0" step="0.01" placeholder="Opcional" defaultValue={item.estimated_unit_price ?? ''} onChange={(event) => { setEstimateOverrides((current) => ({ ...current, [item.id]: event.target.value === '' ? null : Number(event.target.value) })); updateDirtyState(item, event.currentTarget.form) }} className="input mt-1 w-full" /></label>
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-black/5 pt-3">
                          <PendingSubmitButton pendingLabel="Guardando..." disabled={!dirtyItems[item.id]} className="btn btn-secondary btn-sm w-full">Guardar cambios</PendingSubmitButton>
                          <PendingSubmitButton pendingLabel="Borrando..." formAction={deleteShoppingListItem} className="btn-link btn-sm w-full justify-center text-red-700">Borrar</PendingSubmitButton>
                        </div>
                      </div>}
                    </form>
                    )
                  })}
                </div>
                {list.status === 'activa' && <form key={`add-item-${list.id}-${itemSuccessListId === list.id ? itemSuccess : 'empty'}`} action={addShoppingListItem} className="rounded-xl border border-dashed border-ledger-green/30 bg-ledger-green/5 p-4">
                  <p className="mb-3 text-sm font-medium text-ledger-text">Agregar artículo</p>
                  <input type="hidden" name="list_id" value={list.id} />
                  <div className="space-y-3">
                    <label className="block text-xs font-medium text-ledger-muted">Artículo<input name="name" list="shopping-item-suggestions" placeholder="Ej. Leche" required className="input mt-1 w-full text-base" /></label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-xs text-ledger-muted">Cantidad<input name="quantity" type="number" min="0.001" step="0.001" placeholder="Opcional" className="input mt-1 w-full" /></label>
                      <label className="text-xs text-ledger-muted">Unidad<select name="unit" defaultValue="und" className="input mt-1 w-full">{units.map((unit) => <option key={unit}>{unit}</option>)}</select></label>
                    </div>
                    <label className="block text-xs text-ledger-muted">Precio estimado <span className="font-normal">(opcional)</span><input name="estimated_unit_price" type="number" min="0" step="0.01" placeholder="Ej. 4500" className="input mt-1 w-full" /></label>
                    <PendingSubmitButton pendingLabel="Agregando..." className="btn btn-primary w-full">Agregar artículo</PendingSubmitButton>
                  </div>
                  {itemSuccess && itemSuccessListId === list.id && (
                    <p role="status" className="mt-3 rounded-lg border border-ledger-green/20 bg-white/70 px-3 py-2 text-sm text-ledger-green">
                      {itemSuccess}
                    </p>
                  )}
                </form>}
                <div className="grid gap-2 border-t border-black/10 pt-5 sm:flex sm:flex-wrap">
                  {list.status === 'activa' && <button type="button" onClick={() => setSelectedForPurchase((current) => new Set(current).add(list.id))} className="btn btn-primary w-full sm:w-auto">Incluir en compra</button>}
                  {list.status === 'activa' ? <><form action={completeShoppingList}><input type="hidden" name="id" value={list.id} /><input type="hidden" name="observed_on" value={new Date().toLocaleDateString('en-CA')} /><PendingSubmitButton pendingLabel="Archivando..." disabled={hasUnsavedItems || pendingToggleIds.size > 0} className="btn btn-secondary w-full sm:w-auto">Archivar lista</PendingSubmitButton></form>{hasUnsavedItems && <p role="status" className="self-center text-sm text-amber-800">Guarda los cambios pendientes antes de archivar la lista.</p>}</> : <form action={reopenShoppingList}><input type="hidden" name="id" value={list.id} /><PendingSubmitButton pendingLabel="Reabriendo..." className="btn btn-secondary w-full sm:w-auto">Reabrir lista</PendingSubmitButton></form>}
                  <form action={duplicateShoppingList}><input type="hidden" name="id" value={list.id} /><PendingSubmitButton pendingLabel="Duplicando..." className="btn btn-secondary w-full sm:w-auto">Duplicar lista</PendingSubmitButton></form>
                </div>
              </div>
            )}
          </section>
        )
      })}
      {!filteredLists.length && <div className="rounded-xl border border-black/10 bg-white/70 p-8 text-sm text-ledger-muted"><p>{lists.length ? 'No encontramos listas con esos filtros.' : 'Todavía no tienes listas. Crea la primera para organizar tu próxima compra.'}</p>{!lists.length && <a href="#nueva-lista" className="btn btn-secondary mt-3">Crear mi primera lista</a>}</div>}
      </div>
      <datalist id="shopping-item-suggestions">{itemSuggestions.map((name) => <option key={name} value={name} />)}</datalist>
    </section>
  )
}
