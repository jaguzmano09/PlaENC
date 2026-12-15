import { createServiceRoleClient } from '@/lib/supabase/server'
import { getTelegramConfiguration } from '@/lib/telegram/security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST() {
  const config = getTelegramConfiguration()
  if (!config) {
    return Response.json(
      { error: 'telegram_not_configured' },
      { status: 503, headers: { 'cache-control': 'no-store' } },
    )
  }

  const service = createServiceRoleClient()
  const { data: { user }, error: authError } = await service.auth.getUser()
  if (authError || !user) {
    return Response.json(
      { error: 'unauthenticated' },
      { status: 401, headers: { 'cache-control': 'no-store' } },
    )
  }

  // Nota: en producción este endpoint debería protegerse con un rol de administrador
  // o un token de admin para evitar que cualquier usuario configuré el webhook.
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
  if (!siteUrl) {
    return Response.json(
      { error: 'missing_site_url' },
      { status: 500, headers: { 'cache-control': 'no-store' } },
    )
  }

  const webhookUrl = `${siteUrl.replace(/\/$/, '')}/api/telegram/webhook`

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${config.botToken}/setWebhook`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          url: webhookUrl,
          secret_token: config.webhookSecret,
          allowed_updates: ['message'],
        }),
        signal: AbortSignal.timeout(10000),
        cache: 'no-store',
      },
    )

    const result = await response.json()
    if (!response.ok || !result.ok) {
      return Response.json(
        { error: 'telegram_api_error', detail: result.description ?? result },
        { status: 502, headers: { 'cache-control': 'no-store' } },
      )
    }

    return Response.json(
      { ok: true, url: webhookUrl },
      { headers: { 'cache-control': 'no-store' } },
    )
  } catch {
    return Response.json(
      { error: 'webhook_setup_failed' },
      { status: 503, headers: { 'cache-control': 'no-store' } },
    )
  }
}
