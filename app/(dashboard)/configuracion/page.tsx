import Link from 'next/link'
import { redirect } from 'next/navigation'
import { WhatsAppLinking } from '@/components/settings/WhatsAppLinking'
import { WorkspacePageHeader } from '@/components/ui/WorkspacePageHeader'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { getWhatsAppExpenseConfiguration, getWhatsAppLinkConfiguration } from '@/lib/whatsapp/security'

export default async function SettingsPage() {
  const session = await createClient()
  const { data: { user } } = await session.auth.getUser()
  if (!user) redirect('/login')

  const service = createServiceRoleClient()
  const { data: whatsappConnection, error: whatsappConnectionError } = await service
    .from('whatsapp_connections')
    .select('linked_at, consented_at, consent_version')
    .eq('user_id', user.id)
    .maybeSingle()
  const whatsappConfiguration = getWhatsAppLinkConfiguration()
  const whatsappExpenseConfiguration = getWhatsAppExpenseConfiguration()

  return (
    <div className="max-w-4xl">
      <WorkspacePageHeader title="Configuración" description="Administra las preferencias generales de tu espacio financiero." context="Preferencias" />
      <section className="panel mt-7 p-6 sm:p-8">
        <h2 className="font-serif text-2xl text-ledger-text">Consulta y conserva tu información</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ledger-muted">Descarga una copia JSON de tus cuentas, bolsillos, categorías, presupuestos, movimientos, reglas, listas, configuración de rendimiento, eventos de uso, aceptaciones y solicitudes de soporte. La exportación no contiene tokens de conexión de Gmail ni contadores internos de seguridad.</p>
        <a className="btn btn-primary mt-5 w-fit" href="/api/privacy/export">Descargar mis datos</a>
        <div className="mt-7 border-t border-ledger-line pt-5">
          <h3 className="font-medium text-ledger-text">¿Quieres cerrar tu cuenta?</h3>
          <p className="mt-1 text-sm leading-6 text-ledger-muted">Puedes solicitar la eliminación permanente de tu cuenta y de los datos asociados. La acción requiere volver a verificar tu contraseña y no se puede deshacer.</p>
          <Link className="mt-3 inline-flex text-sm font-medium text-red-700 underline" href="/eliminar-cuenta">Revisar eliminación de cuenta</Link>
        </div>
      </section>
      <WhatsAppLinking
        linkedAt={whatsappConnection?.linked_at ?? null}
        statusAvailable={!whatsappConnectionError}
        setupReady={Boolean(whatsappConfiguration)}
        captureReady={Boolean(whatsappExpenseConfiguration)}
        businessNumber={whatsappConfiguration?.businessNumber ?? null}
        consentedAt={whatsappConnection?.consented_at ?? null}
        consentVersion={whatsappConnection?.consent_version ?? null}
      />
    </div>
  )
}
