import { createClient } from '@/lib/supabase/server'
import { WorkspacePageHeader } from '@/components/ui/WorkspacePageHeader'
import { OcrUploadForm } from './OcrUploadForm'
import { isGeminiPrivateDataProcessingApproved } from '@/lib/gemini/client'
import { randomUUID } from 'node:crypto'

export const maxDuration = 60

export default async function OcrPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  const supabase = await createClient()

  const [{ data: accounts, error: accountsError }, { data: wallets, error: walletsError }] = await Promise.all([
    supabase.from('accounts').select('id, name, has_wallets').eq('is_active', true).eq('currency_code', 'COP').order('name'),
    supabase.from('wallets').select('id, name, account_id').eq('is_active', true).order('name'),
  ])

  const loadError = accountsError ?? walletsError
  const externalProviders = [
    ...(isGeminiPrivateDataProcessingApproved() ? ['Google Gemini'] : []),
    ...(process.env.PADDLEOCR_URL && process.env.PADDLEOCR_PRIVATE_DATA_PROCESSING_APPROVED === 'true' ? ['el servicio OCR configurado por PlaENC'] : []),
  ]

  return (
    <div className="max-w-2xl">
      <WorkspacePageHeader guide={["Usa una imagen legible con el monto y la fecha visibles.","Comprueba si existe un borrador en el Centro de revisión antes de volver a enviar la imagen. Corrige cualquier dato incorrecto antes de confirmar."]} title="Registrar por foto" description="Toma una foto legible y revisa el borrador antes de confirmar. Tus saldos no cambian hasta entonces." context="Captura inteligente" />
      <OcrUploadForm
        accounts={loadError ? [] : accounts ?? []}
        wallets={loadError ? [] : wallets ?? []}
        submissionId={randomUUID()}
        externalProviders={externalProviders}
        error={error ?? (loadError ? 'No se pudieron cargar las cuentas. Intenta actualizar la página.' : undefined)}
      />
    </div>
  )
}
