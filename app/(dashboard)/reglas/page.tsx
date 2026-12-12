import { createClient } from '@/lib/supabase/server'
import { WorkspacePageHeader } from '@/components/ui/WorkspacePageHeader'
import { ReviewCenterTabs } from '@/components/ReviewCenterTabs'
import { createRule, toggleRuleActive, deleteRule } from '@/lib/actions/rules'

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

interface Category {
  id: string
  name: string
}

const inputClass = 'input mt-1 w-full'
const matchTypeLabels: Record<string, string> = { contains: 'Contiene', exact: 'Exacta', regex: 'Expresión regular' }

export default async function ReglasPage() {
  const supabase = await createClient()

  const [{ data: rawRules, error: rulesError }, { data: rawCategories, error: categoriesError }] = await Promise.all([
    supabase
      .from('categorization_rules')
      .select('id, pattern, match_type, category_id, source, times_used, last_used_at, is_active, categories(name)')
      .order('times_used', { ascending: false }),
    supabase.from('categories').select('id, name').eq('is_active', true).order('name'),
  ])
  if (rulesError || categoriesError) throw new Error('Categorization rules could not be loaded')

  // Desvinculamos la inferencia 'never' de Supabase
  const rules = (rawRules ?? []) as unknown as Rule[]
  const categories = (rawCategories ?? []) as unknown as Category[]

  return (
    <div className="max-w-4xl">
      <WorkspacePageHeader title="Centro de revisión" description="Revisa tus movimientos y administra las herramientas que te ayudan a organizarlos." context="Reglas de categorización" />
      <ReviewCenterTabs current="/reglas" />

      <div className="mt-8 space-y-3">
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
        {rules.length === 0 && <p className="surface-card p-5 text-sm leading-6 text-ledger-muted">Aún no hay reglas. Se crean automáticamente cuando corriges una categoría en la bandeja de revisión.</p>}
      </div>

      <section className="panel mt-8 p-5 sm:p-6" aria-labelledby="manual-rule-title">
        <h2 id="manual-rule-title" className="font-serif text-xl text-ledger-text">Nueva regla manual</h2>
        <form action={createRule} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="rule-pattern" className="text-xs font-medium text-ledger-muted">Patrón (texto a buscar en la descripción)</label>
            <input id="rule-pattern" name="pattern" required className={inputClass} />
          </div>
          <div>
            <label htmlFor="rule-match-type" className="text-xs font-medium text-ledger-muted">Tipo de coincidencia</label>
            <select id="rule-match-type" name="match_type" defaultValue="contains" className={inputClass}>
              <option value="contains">Contiene</option>
              <option value="exact">Exacto</option>
              <option value="regex">Expresión regular</option>
            </select>
          </div>
          <div>
            <label htmlFor="rule-category" className="text-xs font-medium text-ledger-muted">Categoría</label>
            <select id="rule-category" name="category_id" required className={inputClass}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <button type="submit" className="btn btn-primary">
              Crear regla
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
