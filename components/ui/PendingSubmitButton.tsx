'use client'

import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { useFormStatus } from 'react-dom'

type PendingSubmitButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  pendingLabel: string
  children: ReactNode
}

export function PendingSubmitButton({
  children,
  pendingLabel,
  disabled,
  className = '',
  type = 'submit',
  ...props
}: PendingSubmitButtonProps) {
  const { pending } = useFormStatus()

  return (
    <button
      {...props}
      type={type}
      disabled={pending || disabled}
      aria-busy={pending || undefined}
      className={`${className} disabled:cursor-not-allowed disabled:opacity-60`}
    >
      {pending ? pendingLabel : children}
    </button>
  )
}
