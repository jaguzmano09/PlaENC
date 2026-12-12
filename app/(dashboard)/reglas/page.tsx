import { loadSuggestions } from '@/lib/categorization/load'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { WorkspacePageHeader } from '@/components/ui/WorkspacePageHeader'
import { ReviewCenterTabs } from '@/components/ReviewCenterTabs'
import { toggleRuleActive, deleteRule } from '@/lib/actions/rules'

interface Rule {
  id: string
  pattern: string
  match_type: string
  category_id: string
  source: string
  times_used: number
  last_used_at?: string
  is_active: boolean
  categories?: { name: string } | null
}

const matchTypeLabels: Record<string, string> = { contains: 'Contiene', exact: 'Exacta', regex: 'Expresión regular' }

async function savePreference(form: FormData) {
  'use server'
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) redirect('/login')
  const { patterns, locations } = await loadSuggestions()
  const item = patterns.find(p => p.key === form.get('key') && !p.hidden)
  const destination = String(form.get('destination') || '') || null
  if (!item || (destination && !locations.some(l => l.target === destination))) redirect('/reglas?result=error')
  const { error } = await db.from('destination_preferences').upsert({
    user_id: user.id, pattern_key: item.key, destination, paused: form.has('paused'),
  })
  if (error) redirect('/reglas?result=error')
  revalidatePath('/transacciones/nueva')
  revalidatePath('/reglas')
  redirect('/reglas?result=saved')
}

export default async function ReglasPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const { result } = await searchParams
  const supabase = await createClient()
  const { patterns, locations, unavailable } = await loadSuggestions()
  const visible = patterns.filter(p => !p.hidden)
  const { data: rawRules } = await supabase.from('categorization_rules').select('id, pattern, match_type, category_id, source, times_used, last_used_at, is_active, categories(name)')
  const rules = (rawRules ?? []) as unknown as Rule[]

  return (
    <div className="max-w-4xl">
      <WorkspacePageHeader guide={["Confirma dos gastos con la misma descripción y el mismo destino. Por ejemplo, «Pollo para el almuerzo». También funciona con ingresos, por separado.","Al escribir «Pollo del almuerzo», puedes aceptar la propuesta o elegir otro destino. Si hay destinos contradictorios, PlaENC evita adivinar.","Abre una frase, cambia el destino o marca «Pausar sugerencia» y guarda. Para volver al aprendizaje automático, elige «Según el historial» y quita la pausa."]} title="Centro de revisión" description="Revisa tus movimientos y administra las herramientas que te ayudan a organizarlos." context="Destinos habituales" />
      <ReviewCenterTabs current="/reglas" />

      <div className="mt-8 space-y-3">
        <h2 className="font-serif text-xl">Destinos habituales</h2>
        <p className="text-sm text-ledger-muted">Al escribir una descripción similar, podrás elegir el destino sugerido. Cambiarlo aquí solo afecta futuras sugerencias.</p>
        {result === 'saved' && <p role="status">Preferencia guardada.</p>}
        {result === 'error' && <p role="alert">No se pudo guardar. Revisa el destino e inténtalo de nuevo.</p>}
        {unavailable ? <p role="alert">No se pudieron consultar tus sugerencias.</p> : !visible.length && <p>Verás sugerencias cuando repitas una descripción en el mismo destino al menos dos veces.</p>}
        {visible.map(p => <details key={p.key} className="surface-card p-4">
          <summary className="cursor-pointer break-words"><strong>{p.description}</strong> · {p.type}
            <span className="block text-sm">{p.label ?? 'Destino inactivo'} · {p.paused ? 'Pausada' : p.blocked ? 'Sin coincidencia clara' : p.custom ? 'Personalizada' : p.count + ' registros'}</span>
          </summary>
          <form action={savePreference} className="mt-3 grid gap-3">
            <input type="hidden" name="key" value={p.key}/>
            <label className="min-w-0">Destino sugerido<select className="input w-full" name="destination" defaultValue={p.custom ? p.target : ''}>
              <option value="">Según el historial</option>
              {locations.map(l => <option key={l.target} value={l.target}>{l.label}</option>)}
            </select></label>
            <label><input type="checkbox" name="paused" defaultChecked={p.paused}/> Pausar sugerencia</label>
            <button className="btn btn-primary justify-self-start">Guardar preferencia</button>
          </form>
        </details>)}
        {!!rules.length && <details><summary className="cursor-pointer">Reglas anteriores de categoría</summary>
        <p>Estas reglas no determinan el destino sugerido.</p>
        {rules.map((rule) => (
          <div key={rule.id} className={`surface-card p-5 ${!rule.is_active ? 'opacity-70' : ''}`}>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="break-words text-sm text-ledger-text">
                  &ldquo;{rule.pattern}&rdquo; <span className="text-ledger-muted">· {matchTypeLabels[rule.match_type] ?? 'Personalizada'}</span> <span className="text-ledger-muted">→</span> <span className="font-medium text-ledger-green">{rule.categories?.name ?? 'Categoría no disponible'}</span>
                </p>
                <p className="mt-1 text-xs text-ledger-muted">
                  {rule.source === 'auto_learned' ? 'Aprendida automáticamente' : 'Manual'} · usada {rule.times_used} {rule.times_used === 1 ? 'vez' : 'veces'}
                  {rule.last_used_at && ` · última vez ${new Date(rule.last_used_at).toLocaleDateString('es-CO')}`}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-x-4 gap-y-2 sm:justify-end">
                <form action={toggleRuleActive}>
                  <input type="hidden" name="id" value={rule.id} />
                  <input type="hidden" name="is_active" value={(!rule.is_active).toString()} />
                  <button type="submit" className="btn-link btn-sm">
                    {rule.is_active ? 'Desactivar' : 'Reactivar'}
                  </button>
                </form>
                <form action={deleteRule}>
                  <input type="hidden" name="id" value={rule.id} />
                  <button type="submit" className="btn-link-danger btn-sm">
                    Borrar
                  </button>
                </form>
              </div>
            </div>
          </div>
        ))}
        </details>}
      </div>
    </div>
  )
}
