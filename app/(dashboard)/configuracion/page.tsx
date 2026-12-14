import Link from 'next/link'
import { redirect } from 'next/navigation'
import { WorkspacePageHeader } from '@/components/ui/WorkspacePageHeader'
import { createClient } from '@/lib/supabase/server'

export default async function SettingsPage() {
  const session = await createClient()
  const { data: { user } } = await session.auth.getUser()
  if (!user) redirect('/login')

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
      <section className="panel mt-4 p-5 sm:p-6">
        <h2 className="font-serif text-xl text-ledger-text">Registro de gastos por Telegram</h2>
        <p className="mt-2 text-sm leading-6 text-ledger-muted">Esta integración está en preparación y todavía no está disponible. No envíes información financiera a un bot de PlaENC hasta que anunciemos su activación y publiquemos el aviso de privacidad correspondiente.</p>
      </section>
    </div>
  )
}
