import { createClient } from '@/lib/supabase/server'
import { WorkspacePageHeader } from '@/components/ui/WorkspacePageHeader'
import { ReviewCenterTabs } from '@/components/ReviewCenterTabs'
import { createEmailSource, toggleEmailSourceActive } from '@/lib/actions/email-sources'
import { isGeminiPrivateDataProcessingApproved } from '@/lib/gemini/client'

const inputClass = 'input mt-1 w-full'

export default async function CorreoPage({
  searchParams,
}: {
  searchParams: Promise<{ connected?: string; error?: string; paused?: string }>
}) {
  const { connected, error, paused } = await searchParams
  const processingAvailable = isGeminiPrivateDataProcessingApproved()
  const supabase = await createClient()

  const [{ data: connectionData, error: connectionError }, { data: sourcesData, error: sourcesError }, { data: accountsData, error: accountsError }] = await Promise.all([
    supabase.from('gmail_connections').select('is_active, token_expires_at, gmail_history_id').maybeSingle(),
    supabase.from('email_sources').select('id, email_address, account_id, is_active, accounts(name)'),
    supabase.from('accounts').select('id, name').eq('is_active', true).order('name'),
  ])
  if (connectionError || sourcesError || accountsError) throw new Error('Email settings could not be loaded')
  const connection = connectionData as { is_active: boolean; token_expires_at: string | null; gmail_history_id: string | null } | null
  const sources = sourcesData as Array<{
    id: string
    email_address: string
    account_id: string
    is_active: boolean
    accounts: { name: string } | null
  }> | null
  const accounts = accountsData as Array<{ id: string; name: string }> | null

  return (
    <div className="max-w-4xl">
      <WorkspacePageHeader guide={["Comprueba el estado de la conexión antes de importar correos.","Busca los movimientos importados en «Por revisar». Verifica cada uno antes de confirmarlo."]} title="Centro de revisión" description="Revisa tus movimientos y administra las herramientas que te ayudan a organizarlos." context="Correo e integraciones" />
      <ReviewCenterTabs current="/correo" />

      {connected && <p role="status" className="feedback feedback-success mt-4">Gmail conectado correctamente.</p>}
      {error && <p role="alert" className="feedback feedback-error mt-4">{decodeURIComponent(error)}</p>}
      {paused && <p role="status" className="feedback feedback-warning mt-4">La sincronización de Gmail está pausada porque el procesamiento externo de contenido financiero no está aprobado.</p>}

      <section className="panel mt-7 p-5">
        <p className="text-sm text-ledger-text">Conexión con Gmail</p>
        {!processingAvailable && (
          <p role="status" className="mt-2 text-sm text-ledger-muted">
            Sincronización pausada. No descargamos ni procesamos mensajes hasta aprobar la privacidad y retención del proveedor.
          </p>
        )}
        {connection ? (
          <p className="mt-1 text-xs text-ledger-muted">
            Sincronización: {connection.is_active ? 'activa' : 'pausada'}
          </p>
        ) : (
          <p className="mt-1 text-xs text-ledger-muted">Aún no has conectado tu Gmail.</p>
        )}
        {processingAvailable ? (
          <a href="/api/gmail/connect" className="btn btn-primary mt-3">
            {connection ? 'Reconectar Gmail' : 'Conectar Gmail'}
          </a>
        ) : (
          <button type="button" disabled className="btn btn-primary mt-3">
            Gmail no disponible temporalmente
          </button>
        )}
      </section>

      <section className="mt-8">
        <h2 className="font-serif text-lg text-ledger-text">Direcciones autorizadas</h2>
        <div className="mt-4 space-y-2">
          {(sources ?? []).map((s) => (
            <div key={s.id} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-ledger-line bg-white p-4">
              <div className="min-w-0 flex-1">
                <p className="break-all text-sm font-medium text-ledger-text">{s.email_address}</p>
                <p className="mt-1 text-xs text-ledger-muted">Cuenta: {s.accounts?.name ?? 'Sin cuenta asociada'}</p>
              </div>
              <form action={toggleEmailSourceActive} className="flex shrink-0 flex-col items-end gap-2">
                <input type="hidden" name="id" value={s.id} />
                <input type="hidden" name="is_active" value={(!s.is_active).toString()} />
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${s.is_active ? 'bg-ledger-green/10 text-ledger-green' : 'bg-ledger-paper text-ledger-muted'}`}>{s.is_active ? 'Activa' : 'Pausada'}</span>
                <button type="submit" className="btn-link btn-sm">
                  {s.is_active ? 'Desactivar' : 'Reactivar'}
                </button>
              </form>
            </div>
          ))}
        </div>

        <form action={createEmailSource} className="mt-4 flex flex-col gap-3 rounded-xl border border-dashed border-ledger-line p-4 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="authorized-email-address" className="text-xs font-medium text-ledger-muted">Correo remitente</label>
            <input id="authorized-email-address" name="email_address" type="email" autoComplete="email" required placeholder="alertas@bancolombia.com.co" className={inputClass} />
          </div>
          <div className="flex-1">
            <label htmlFor="authorized-email-account" className="text-xs font-medium text-ledger-muted">Cuenta</label>
            <select id="authorized-email-account" name="account_id" required className={inputClass}>
              {(accounts ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <button type="submit" className="btn btn-primary w-full shrink-0 sm:w-auto">
            Agregar
          </button>
        </form>
      </section>
    </div>
  )
}
