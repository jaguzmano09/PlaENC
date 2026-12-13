'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export async function acceptCurrentDocuments(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { error } = await supabase.rpc('accept_current_documents')
  if (error) {
    redirect(`/consentimiento?error=${encodeURIComponent('No pudimos registrar tu aceptación. Inténtalo de nuevo.')}`)
  }

  revalidatePath('/', 'layout')
  redirect(getSafeReturnPath(formData.get('next')))
}

function getSafeReturnPath(value: FormDataEntryValue | null) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/'
  try {
    const target = new URL(value, 'https://plaenc.invalid')
    return target.origin === 'https://plaenc.invalid' ? `${target.pathname}${target.search}${target.hash}` : '/'
  } catch {
    return '/'
  }
}
