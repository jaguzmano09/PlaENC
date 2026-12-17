import { WorkspacePageHeader } from '@/components/ui/WorkspacePageHeader'
import { ReviewCenterTabs } from '@/components/ReviewCenterTabs'
import { TelegramLinking } from '@/components/settings/TelegramLinking'
import { getTelegramStatus } from '@/lib/actions/telegram-status'

export default async function TelegramReviewPage() {
  const status = await getTelegramStatus()
  return <div className="max-w-4xl space-y-6">
    <WorkspacePageHeader guide={['Acepta el aviso de privacidad y pulsa «Continuar con Telegram».', 'Pulsa «Abrir en Telegram» y autoriza la vinculación dentro de Telegram.', 'Regresa a PlaENC y verifica que el estado diga «Vinculado».']} title="Centro de revisión" description="Administra la conexión de Telegram para preparar gastos desde un chat privado." context="Conexiones" />
    <ReviewCenterTabs current="/revision/telegram" />
    <section className="panel p-4 sm:p-6">
      <div className="mb-4">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ledger-green">Registro desde el chat</p>
        <h2 className="mt-1 font-serif text-2xl text-ledger-text">Telegram</h2>
        <p className="mt-2 text-sm leading-6 text-ledger-muted">Vincula una cuenta personal de Telegram para preparar gastos, ingresos y consultar tus movimientos. Cada registro requiere tu confirmación; el registro de ingresos solicita una autorización adicional en el chat.</p>
      </div>
      <TelegramLinking
        linkedAt={status.linkedAt}
        configured={status.configured}
        linkingEnabled={status.linkingEnabled}
        captureEnabled={status.captureEnabled}
        consentVersion={status.consentVersion}
        botUsername={status.botUsername}
        loginUrl={status.loginUrl}
      />
    </section>
  </div>
}
