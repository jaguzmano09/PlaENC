'use client'

import { useState } from 'react'
import { useFormStatus } from 'react-dom'
import { createAccount } from '@/lib/actions/accounts'

type CurrencyChoice = 'COP' | 'USD' | 'EUR' | 'USDC' | 'OTHER'

const inputClass = 'input mt-1 w-full'

export function AccountCreator({ guided = false }: { guided?: boolean }) {
  const [currencyChoice, setCurrencyChoice] = useState<CurrencyChoice>('COP')
  const [customCurrency, setCustomCurrency] = useState('')

  return (
    <section aria-labelledby="create-account-title" className="surface-card p-5 sm:p-6">
      <h2 id="create-account-title" className="font-serif text-2xl text-ledger-text">Crear una cuenta</h2>
      <p className="mt-1 max-w-2xl text-sm leading-6 text-ledger-muted">
        Nombra la cuenta, elige su moneda y decide si organizarás el saldo en bolsillos.
      </p>

      <form action={createAccount} className="mt-5 space-y-5">
        {guided && <input type="hidden" name="guided" value="1" />}
        <label className="block max-w-xl text-sm font-medium text-ledger-text">
          Nombre de la cuenta
          <input name="name" required maxLength={80} autoComplete="off" className={inputClass} placeholder="Ej. Airtm, efectivo o banco principal" />
        </label>

        <div className="grid gap-5 lg:grid-cols-2">
          <div>
            <label htmlFor="account-currency" className="block text-sm font-medium text-ledger-text">Moneda de la cuenta</label>
            <select
              id="account-currency"
              name={currencyChoice === 'OTHER' ? undefined : 'currency_code'}
              value={currencyChoice}
              onChange={(event) => setCurrencyChoice(event.target.value as CurrencyChoice)}
              className={inputClass}
              aria-describedby="account-currency-help"
            >
              <option value="COP">Peso colombiano (COP)</option>
              <option value="USD">Dólar estadounidense (USD)</option>
              <option value="EUR">Euro (EUR)</option>
              <option value="USDC">USD Coin (USDC)</option>
              <option value="OTHER">Otra moneda…</option>
            </select>
            {currencyChoice === 'OTHER' && (
              <label className="mt-3 block text-sm font-medium text-ledger-text">
                Código de la moneda
                <input
                  name="currency_code"
                  value={customCurrency}
                  onChange={(event) => setCustomCurrency(event.target.value.toUpperCase())}
                  required
                  minLength={3}
                  maxLength={5}
                  pattern="[A-Z]{3,5}"
                  autoCapitalize="characters"
                  spellCheck={false}
                  className={inputClass}
                  placeholder="Ej. MXN"
                />
              </label>
            )}
            <p id="account-currency-help" className="mt-2 text-xs leading-5 text-ledger-muted">
              Elige la moneda del saldo real. Los bolsillos usarán la misma; defínela antes de registrar movimientos o rendimientos.
            </p>
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-ledger-text">¿Cómo organizas esta cuenta?</legend>
            <div className="mt-1 grid gap-2 sm:grid-cols-2">
              <label className="flex min-h-20 cursor-pointer items-start gap-3 rounded-xl border border-black/10 px-3 py-3 transition-colors hover:border-ledger-green/40 has-[:checked]:border-ledger-green has-[:checked]:bg-ledger-green/5 focus-within:ring-2 focus-within:ring-ledger-green/25">
                <input type="radio" name="has_wallets" value="false" defaultChecked className="mt-1 accent-ledger-green" />
                <span><span className="block text-sm font-semibold text-ledger-text">Sin bolsillos</span><span className="mt-1 block text-xs leading-5 text-ledger-muted">Todo el saldo se registra en la cuenta.</span></span>
              </label>
              <label className="flex min-h-20 cursor-pointer items-start gap-3 rounded-xl border border-black/10 px-3 py-3 transition-colors hover:border-ledger-green/40 has-[:checked]:border-ledger-green has-[:checked]:bg-ledger-green/5 focus-within:ring-2 focus-within:ring-ledger-green/25">
                <input type="radio" name="has_wallets" value="true" className="mt-1 accent-ledger-green" />
                <span><span className="block text-sm font-semibold text-ledger-text">Con bolsillos</span><span className="mt-1 block text-xs leading-5 text-ledger-muted">Separa el saldo en destinos dentro de ella.</span></span>
              </label>
            </div>
            <p className="mt-2 text-xs leading-5 text-ledger-muted">Si eliges bolsillos, crea el primero en la cuenta nueva.</p>
          </fieldset>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.07] pt-4">
          <p className="text-xs text-ledger-muted">La categoría se asigna desde la primera transacción.</p>
          <CreateButton />
        </div>
      </form>
    </section>
  )
}

function CreateButton() {
  const { pending } = useFormStatus()
  return <button type="submit" disabled={pending} className="btn btn-primary min-h-11 w-full sm:w-auto">
    {pending ? 'Creando cuenta…' : 'Crear cuenta'}
  </button>
}
