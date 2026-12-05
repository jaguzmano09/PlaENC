import type { Metadata } from 'next'
import Link from 'next/link'
import { confirmEmail } from './confirm-email'

export const metadata: Metadata = {
  title: 'Confirmar correo',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default async function ConfirmEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string; type?: string }>
}) {
  const { token_hash: tokenHash, type } = await searchParams
  const validLink = typeof tokenHash === 'string' && tokenHash.length >= 16 && tokenHash.length <= 2048 && type === 'email'

  return (
    <section className="mx-auto max-w-xl px-4 py-20 sm:py-28">
      <div className="rounded-2xl border border-ledger-line bg-white p-6 shadow-sm sm:p-9">
        <h1 className="font-serif text-3xl text-ledger-text">Confirma tu correo</h1>
        {validLink ? (
          <>
            <p className="mt-3 text-sm leading-6 text-ledger-muted">Confirma tu dirección para entrar a tu espacio financiero. Este enlace se puede usar una sola vez.</p>
            <form action={confirmEmail} className="mt-7">
              <input type="hidden" name="token_hash" value={tokenHash} />
              <button type="submit" className="btn btn-primary w-full">Confirmar mi correo</button>
            </form>
          </>
        ) : (
          <>
            <p className="mt-3 text-sm leading-6 text-ledger-muted">El enlace está incompleto. Solicita uno nuevo desde el acceso a PlaENC.</p>
            <Link href="/login?confirmation_error=invalid" className="btn btn-primary mt-7">Ir al acceso</Link>
          </>
        )}
      </div>
    </section>
  )
}
