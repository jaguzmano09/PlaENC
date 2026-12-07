'use client'

import { useFormStatus } from 'react-dom'
import { signOut } from '@/lib/actions/auth'

function SubmitButton() {
  const { pending } = useFormStatus()
  return <button type="submit" disabled={pending} aria-busy={pending} className="sign-out-button">
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M8 3H3v14h5m4-11 4 4-4 4m-5-4h9" strokeLinecap="round" strokeLinejoin="round" /></svg>
    <span>{pending ? 'Cerrando…' : 'Salir'}</span>
    <span className="sr-only"> de la cuenta</span>
  </button>
}

export function SignOutButton() {
  return <form action={signOut}><SubmitButton /></form>
}
