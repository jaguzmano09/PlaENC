'use server'

import { randomInt } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { getWhatsAppLinkConfiguration, keyedDigest } from '@/lib/whatsapp/security'

export type WhatsAppLinkActionResult =
  | { ok: true; code: string; expiresAt: string; waLink: string }
  | { ok: false; message: string }

export async function startWhatsAppLink(): Promise<WhatsAppLinkActionResult> {
  const session = await createClient()
  const { data: { user } } = await session.auth.getUser()
  if (!user) return { ok: false, message: 'Inicia sesión para vincular WhatsApp.' }

  const configuration = getWhatsAppLinkConfiguration()
  if (!configuration) {
    return { ok: false, message: 'La conexión de WhatsApp aún no está configurada. Inténtalo más adelante.' }
  }

  const service = createServiceRoleClient()
  const { data: existing, error: lookupError } = await service
    .from('whatsapp_connections')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle()
  if (lookupError) return { ok: false, message: 'No pudimos consultar el estado de la conexión. Inténtalo de nuevo.' }
  if (existing) return { ok: false, message: 'Ya hay un número vinculado. Desvincúlalo antes de conectar otro.' }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = randomInt(0, 100_000_000).toString().padStart(8, '0')
    const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString()
    const { data, error } = await service.rpc('create_whatsapp_link_challenge', {
      p_user_id: user.id,
      p_code_hash: keyedDigest(configuration.linkSecret, code),
      p_expires_at: expiresAt,
    })

    if (error?.code === '23505') continue
    if (error) return { ok: false, message: 'No pudimos crear un código de vinculación. Inténtalo más tarde.' }
    if (!data) return { ok: false, message: 'Espera un minuto antes de solicitar otro código.' }

    const message = encodeURIComponent(`VINCULAR ${code}`)
    return {
      ok: true,
      code,
      expiresAt,
      waLink: `https://wa.me/${configuration.businessNumber}?text=${message}`,
    }
  }

  return { ok: false, message: 'No pudimos crear un código único. Inténtalo de nuevo.' }
}

export async function unlinkWhatsApp(): Promise<{ ok: boolean; message: string }> {
  const session = await createClient()
  const { data: { user } } = await session.auth.getUser()
  if (!user) return { ok: false, message: 'Inicia sesión para administrar esta conexión.' }

  const { data, error } = await createServiceRoleClient().rpc('unlink_whatsapp_number', { p_user_id: user.id })
  if (error || !data) return { ok: false, message: 'No pudimos desvincular WhatsApp. Inténtalo de nuevo.' }
  revalidatePath('/configuracion')
  return { ok: true, message: 'WhatsApp quedó desvinculado y se borraron sus borradores pendientes.' }
}
