'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export async function confirmEmail(formData: FormData) {
  const tokenHash = formData.get('token_hash')
  if (typeof tokenHash !== 'string' || tokenHash.length < 16 || tokenHash.length > 2048 || /\s/.test(tokenHash)) {
    redirect('/login?confirmation_error=invalid')
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'email' })
  if (error) redirect('/login?confirmation_error=expired')
  redirect('/')
}
