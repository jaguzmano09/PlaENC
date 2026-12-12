import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { WorkspacePageHeader } from '@/components/ui/WorkspacePageHeader'
import {
  createWallet,
  createYieldConfig,
  deleteYieldRate,
  toggleAccountActive,
  toggleWalletActive,
  toggleYieldConfig,
  updateYieldRate,
} from '@/lib/actions/accounts'
import { addEstimatedYieldToExpenseStatuses, getExpenseLocationStatuses, type ExpenseLocationStatusWithYield } from '@/lib/data/expense-location-status'
import { getMonthSummary } from '@/lib/data/dashboard'
import { currentYearMonth, yearMonthToDate } from '@/lib/date-utils'
import { MonthSelector } from '@/components/MonthSelector'
import { updateWalletBudgetThreshold } from '@/lib/actions/budgets'
import { formatMoney } from '@/lib/finance/currency'
import { calculateAvailableBalance } from '@/lib/finance/available'
import { AccountCreator } from './AccountCreator'

const inputClass = 'input mt-1 w-full'

type Account = { id: string; name: string; category_id: string | null; has_wallets: boolean; is_active: boolean; currency_code: string }
type Wallet = {
  id: string
  name: string
  account_id: string
  category_id: string | null
  is_active: boolean
}
type YieldConfig = {
  id: string
  account_id: string | null
  wallet_id: string | null
  start_date: string
  is_active: boolean
}
type YieldRate = { id: string; config_id: string; ea_percent: number; valid_from: string }
type MonthlyBudget = {
  wallet_id: string | null
  account_id: string | null
  assigned_amount: number
  rollover_amount: number
  total_budget: number
  alert_threshold_percent: number | null
}

export default async function CuentasPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string; month?: string; created?: string; create?: string; focus?: string; guide?: string; guide_next?: string; wallet_created?: string }>
}) {
  const params = await searchParams
  const yearMonth = params.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month) ? params.month : currentYearMonth()
  const supabase = await createClient()
  const periodMonth = yearMonthToDate(yearMonth)

  const [{ data: accountsData, error: accountsError }, { data: walletsData, error: walletsError }, { data: yieldConfigsData, error: configsError }, { data: yieldRatesData, error: ratesError }, locationStatusesRaw, { data: budgetsData, error: budgetsError }] = await Promise.all([
    supabase.from('accounts').select('id, name, category_id, has_wallets, is_active, currency_code').order('name'),
    supabase.from('wallets').select('id, name, account_id, category_id, is_active').order('name'),
    supabase.from('yield_configs').select('id, account_id, wallet_id, start_date, is_active'),
    supabase.from('yield_rates').select('id, config_id, ea_percent, valid_from').order('valid_from', { ascending: false }),
    getExpenseLocationStatuses(supabase, periodMonth),
    supabase.from('wallet_budgets').select('wallet_id, account_id, assigned_amount, rollover_amount, total_budget, alert_threshold_percent').eq('period_month', periodMonth),
  ])
  if (accountsError || walletsError || configsError || ratesError || budgetsError) throw new Error('Account data could not be loaded')
  const currencies = Array.from(new Set((accountsData ?? []).map((account) => account.currency_code)))
  const summaries = await Promise.all(currencies.map(async (currency) => [currency, await getMonthSummary(supabase, periodMonth, currency)] as const))
  const summaryByCurrency = new Map(summaries)
  const allCurrencyYield = {
    yieldByWallet: new Map(summaries.flatMap(([, item]) => Array.from(item.yieldByWallet.entries()))),
    yieldByAccount: new Map(summaries.flatMap(([, item]) => Array.from(item.yieldByAccount.entries()))),
  }
  const locationStatuses = addEstimatedYieldToExpenseStatuses(locationStatusesRaw, allCurrencyYield)
  const accounts = accountsData as Account[] | null
  const createdAccount = (accounts ?? []).find((account) => account.id === params.created)
  const guidedAccount = (accounts ?? []).find((account) => account.id === (params.created ?? params.focus))
  const wallets = walletsData as Wallet[] | null
  const createdWallet = (wallets ?? []).find(wallet => wallet.id === params.wallet_created && wallet.account_id === guidedAccount?.id)
  const guidedWallet = createdWallet ?? (wallets ?? []).find(wallet => wallet.account_id === guidedAccount?.id && wallet.is_active)
  const yieldConfigs = yieldConfigsData as YieldConfig[] | null
  const yieldRates = yieldRatesData as YieldRate[] | null
  const monthlyBudgets = (budgetsData ?? []) as MonthlyBudget[]
  const statusByTarget = new Map<string, ExpenseLocationStatusWithYield>(
    locationStatuses.map((status) => [`${status.location_type}:${status.location_id}`, status]),
  )
  const budgetByTarget = new Map(monthlyBudgets.map((budget) => [
    `${budget.wallet_id ? 'wallet' : 'account'}:${budget.wallet_id ?? budget.account_id}`,
    budget,
  ]))
  const configByTarget = new Map(
    (yieldConfigs ?? []).map((config) => [`${config.account_id ? 'account' : 'wallet'}:${config.account_id ?? config.wallet_id}`, config]),
  )
  const ratesByConfig = new Map<string, YieldRate[]>()
  for (const rate of yieldRates ?? []) {
    ratesByConfig.set(rate.config_id, [...(ratesByConfig.get(rate.config_id) ?? []), rate])
  }

  const walletsByAccount = new Map<string, typeof wallets>()
  for (const w of wallets ?? []) {
    const list = walletsByAccount.get(w.account_id) ?? []
    list.push(w)
    walletsByAccount.set(w.account_id, list)
  }

  const accountHasPeriodActivity = (account: Account) => {
    const summary = summaryByCurrency.get(account.currency_code)
    const movement = summary?.accountById.get(account.id)
    const accountActivity = Boolean(movement && [
      movement.ingreso,
      movement.gasto,
      movement.ahorro,
      movement.inversion,
      movement.transferencia,
      movement.transferIn,
      movement.transferOut,
      movement.rollover,
    ].some((value) => value !== 0))
    const pocketActivity = (walletsByAccount.get(account.id) ?? []).some((wallet) => summary?.walletIdsWithMovement.has(wallet.id))
    return accountActivity || pocketActivity
  }
  const accountHasPeriodBudget = (account: Account) => account.has_wallets
    ? (walletsByAccount.get(account.id) ?? []).some((wallet) => budgetByTarget.has(`wallet:${wallet.id}`))
    : budgetByTarget.has(`account:${account.id}`)
  const orderedAccounts = [...(accounts ?? [])].sort((a, b) => {
    const priority = (account: Account) => account.is_active && (accountHasPeriodActivity(account) || accountHasPeriodBudget(account)) ? 0 : account.is_active ? 1 : 2
    return priority(a) - priority(b)
      || Number(b.is_active) - Number(a.is_active)
      || Number(accountHasPeriodActivity(b)) - Number(accountHasPeriodActivity(a))
      || a.name.localeCompare(b.name, 'es-CO')
  })
  const currentAccounts = orderedAccounts.filter((account) => account.is_active && (accountHasPeriodActivity(account) || accountHasPeriodBudget(account)))
  const otherAccounts = orderedAccounts.filter((account) => !currentAccounts.includes(account))

  walletsByAccount.forEach((accountWallets, accountId) => {
    if (!accountWallets) return
    const account = (accounts ?? []).find((item) => item.id === accountId)
    const summary = account ? summaryByCurrency.get(account.currency_code) : undefined
    accountWallets.sort((a, b) => {
      const priority = (wallet: Wallet) => wallet.is_active && (summary?.walletIdsWithMovement.has(wallet.id) || budgetByTarget.has(`wallet:${wallet.id}`)) ? 0 : wallet.is_active ? 1 : 2
      return priority(a) - priority(b)
        || Number(b.is_active) - Number(a.is_active)
        || Number(Boolean(summary?.walletIdsWithMovement.has(b.id))) - Number(Boolean(summary?.walletIdsWithMovement.has(a.id)))
        || a.name.localeCompare(b.name, 'es-CO')
    })
  })

  const renderAccount = (account: Account) => (

          <section id={`cuenta-${account.id}`} key={account.id} className={`surface-card scroll-mt-6 overflow-hidden ${!account.is_active ? 'opacity-75' : ''}`}>
            <div className="flex flex-col items-start justify-between gap-4 border-b border-ledger-line/70 bg-ledger-paper/30 px-5 py-5 sm:flex-row sm:px-6">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ledger-green text-lg font-semibold text-white">
                  {account.name.trim().charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="min-w-0 break-words text-lg font-semibold text-ledger-text [overflow-wrap:anywhere]">{account.name}</h2>
                    <span className="rounded-full bg-black/[0.05] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-ledger-text">{account.currency_code}</span>
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${account.is_active ? 'bg-ledger-green/10 text-ledger-green' : 'bg-black/5 text-ledger-muted'}`}>
                      {account.is_active ? 'Activa' : 'Inactiva'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ledger-muted">
                    {account.has_wallets ? 'El saldo se organiza por bolsillos' : 'El saldo pertenece directamente a esta cuenta'}
                  </p>
                </div>
              </div>
              <form action={toggleAccountActive}>
                <input type="hidden" name="id" value={account.id} />
                <input type="hidden" name="is_active" value={(!account.is_active).toString()} />
                <button type="submit" className="btn btn-secondary btn-sm">
                  {account.is_active ? 'Desactivar cuenta' : 'Reactivar cuenta'}
                </button>
              </form>
            </div>

            <div className="min-w-0 px-5 py-5 sm:px-6">
              {!account.has_wallets && <LocationSummary status={statusByTarget.get(`account:${account.id}`)} budget={budgetByTarget.get(`account:${account.id}`)} locationId={account.id} spent={summaryByCurrency.get(account.currency_code)?.accountById.get(account.id)?.gasto ?? 0} savingsNet={summaryByCurrency.get(account.currency_code)?.accountById.get(account.id)?.savingsNet ?? 0} transferMovement={(summaryByCurrency.get(account.currency_code)?.accountById.get(account.id)?.transferIn ?? 0) - (summaryByCurrency.get(account.currency_code)?.accountById.get(account.id)?.transferOut ?? 0)} yieldAmount={summaryByCurrency.get(account.currency_code)?.yieldByAccount.get(account.id) ?? 0} periodMonth={periodMonth} isActive={account.is_active} currencyCode={account.currency_code} />}
              {account.has_wallets && (
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-ledger-text">Bolsillos</h3>
                      <p className="mt-0.5 text-xs text-ledger-muted">{(walletsByAccount.get(account.id) ?? []).length} destinos dentro de esta cuenta</p>
                    </div>
                    <span className="rounded-full bg-black/[0.04] px-2.5 py-1 text-xs text-ledger-muted">Distribución interna</span>
                  </div>
                  <ul className="divide-y divide-black/5 overflow-hidden rounded-xl border border-black/5">
                  {(walletsByAccount.get(account.id) ?? []).map((wallet) => {
                    const config = configByTarget.get(`wallet:${wallet.id}`)
                    return (
                      <li id={`bolsillo-${wallet.id}`} key={wallet.id} className={`bg-white px-4 py-3 ${!wallet.is_active ? 'bg-black/[0.02]' : ''}`}>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span className="h-2 w-2 rounded-full bg-ledger-green" />
                            <span className={`text-sm font-medium ${!wallet.is_active ? 'text-ledger-muted line-through' : 'text-ledger-text'}`}>{wallet.name}</span>
                            {!wallet.is_active && <span className="text-[11px] text-ledger-muted">Inactivo</span>}
                          </div>
                          <form action={toggleWalletActive}>
                            <input type="hidden" name="id" value={wallet.id} />
                            <input type="hidden" name="is_active" value={(!wallet.is_active).toString()} />
                            <button type="submit" className="btn-link btn-sm">
                              {wallet.is_active ? 'Desactivar' : 'Reactivar'}
                            </button>
                          </form>
                        </div>
                        <YieldSettings
                          targetId={wallet.id}
                          targetType="wallet"
                          config={config}
                          rates={config ? ratesByConfig.get(config.id) ?? [] : []}
                        />
                        <LocationSummary status={statusByTarget.get(`wallet:${wallet.id}`)} budget={budgetByTarget.get(`wallet:${wallet.id}`)} locationId={wallet.id} walletId={wallet.id} spent={summaryByCurrency.get(account.currency_code)?.gastoByWallet.get(wallet.id) ?? 0} savingsNet={summaryByCurrency.get(account.currency_code)?.savingsByWallet.get(wallet.id) ?? 0} transferMovement={summaryByCurrency.get(account.currency_code)?.transferByWallet.get(wallet.id) ?? 0} yieldAmount={summaryByCurrency.get(account.currency_code)?.yieldByWallet.get(wallet.id) ?? 0} periodMonth={periodMonth} isActive={wallet.is_active} currencyCode={account.currency_code} />
                      </li>
                    )
                  })}
                  </ul>
                </div>
              )}
              <form action={createWallet} className="mt-5 flex flex-col gap-2 rounded-xl border border-dashed border-ledger-green/30 bg-ledger-green/[0.03] p-3 sm:flex-row">
                <input type="hidden" name="account_id" value={account.id} />
                {params.guide_next === '1' && guidedAccount?.id === account.id && <input type="hidden" name="guided" value="1" />}
                <label htmlFor={`wallet-name-${account.id}`} className="sr-only">Nombre del bolsillo</label>
                <input id={`wallet-name-${account.id}`} name="name" placeholder="Nombre del bolsillo, ej. viaje" required aria-describedby={`wallet-name-help-${account.id}`} className={`${inputClass} !mt-0 min-w-0 flex-1`} />
                <button type="submit" className="btn btn-primary btn-sm shrink-0">
                  Crear bolsillo
                </button>
              </form>
              <p id={`wallet-name-help-${account.id}`} className="sr-only">Escribe el nombre del bolsillo que quieres crear dentro de esta cuenta.</p>
            </div>

            {!account.has_wallets && (
              <YieldSettings
                targetId={account.id}
                targetType="account"
                config={configByTarget.get(`account:${account.id}`)}
                rates={configByTarget.get(`account:${account.id}`) ? ratesByConfig.get(configByTarget.get(`account:${account.id}`)!.id) ?? [] : []}
              />
            )}
          </section>
  )

  return (
    <div className="max-w-5xl">
      <WorkspacePageHeader guide={["Elige la moneda de la cuenta. Si tu banco separa el dinero en bolsillos, crea uno por cada destino.","Registra un ingreso para asignar categoría y presupuesto. Elige el bolsillo concreto si la cuenta tiene varios."]}
        title="Cuentas y bolsillos"
        description="Administra tus cuentas, bolsillos y su presupuesto mensual en un solo lugar. Disponible incluye movimientos del mes y rendimiento estimado."
        context={<><span>{(accounts ?? []).length} cuentas registradas</span><MonthSelector yearMonth={yearMonth} basePath="/cuentas" label="Mes de los saldos" /></>}
        actions={<Link href={`/cuentas?create=1&month=${yearMonth}#crear-cuenta`} className="btn btn-primary">Crear cuenta</Link>}
      />

      {params.error && <p role="alert" className="feedback feedback-error mt-5">{decodeURIComponent(params.error)}</p>}
      {params.success && <p role="status" className="feedback feedback-success mt-5">{decodeURIComponent(params.success)}</p>}
      {createdAccount && <p role="status" className="feedback feedback-success mt-5">
        Cuenta «{createdAccount.name}» creada. {createdAccount.has_wallets ? 'Crea su primer bolsillo para registrar movimientos.' : 'Ya puedes registrar su primer ingreso.'}{' '}
        <a className="font-semibold underline underline-offset-2" href={`#cuenta-${createdAccount.id}`}>Ir a la cuenta</a>
      </p>}
      {guidedAccount && params.guide_next === '1' && <div className="feedback feedback-success mt-3"><p>{guidedAccount.has_wallets && !guidedWallet ? `Crea el primer bolsillo de ${guidedAccount.name} para registrar allí el ingreso.` : 'El siguiente paso es registrar un ingreso en este destino.'}</p>{(!guidedAccount.has_wallets || guidedWallet) && <Link className="font-semibold underline underline-offset-2" href={`/transacciones/nueva?type=Ingreso&guide=1&account_id=${guidedAccount.id}${guidedWallet ? `&wallet_id=${guidedWallet.id}` : ''}`}>Continuar con el ingreso</Link>}{guidedAccount.has_wallets && !guidedWallet && <a href={`#cuenta-${guidedAccount.id}`} className="font-semibold underline underline-offset-2">Ir a crear el bolsillo</a>}</div>}

      {(accounts ?? []).length > 0 && <div className="mt-8 flex flex-wrap items-end justify-between gap-2">
        <h2 className="font-serif text-2xl text-ledger-text">Tus cuentas</h2>
        <p className="text-xs text-ledger-muted">Activas con movimiento o presupuesto en {yearMonth}; luego, el resto de tus cuentas.</p>
      </div>}

      <div className="mt-4 space-y-5">
        {currentAccounts.map(renderAccount)}
        {otherAccounts.length > 0 && <details className="panel overflow-hidden" open={otherAccounts.some((account) => account.id === params.focus || account.id === params.created)}><summary className="cursor-pointer px-5 py-4 text-sm font-semibold text-ledger-green sm:px-6">Otras cuentas · {otherAccounts.length}<span className="ml-2 text-xs font-normal text-ledger-muted">Sin actividad ni presupuesto en este mes, o desactivadas</span></summary><div className="space-y-4 border-t border-ledger-line p-4 sm:p-5">{otherAccounts.map(renderAccount)}</div></details>}
      </div>

      <details id="crear-cuenta" open={(accounts ?? []).length === 0 || params.create === '1'} className="panel mt-8 overflow-hidden">
        <summary className="cursor-pointer list-none px-5 py-4 text-sm font-semibold text-ledger-green sm:px-6">
          {(accounts ?? []).length === 0 ? 'Crear tu primera cuenta' : 'Crear otra cuenta'}
        </summary>
        <div className="border-t border-black/[0.06] p-5 sm:p-6">
          <AccountCreator guided={params.guide === '1'} />
        </div>
      </details>

    </div>
  )
}

function LocationSummary({
  status,
  budget,
  locationId,
  walletId,
  spent,
  savingsNet,
  transferMovement,
  yieldAmount,
  periodMonth,
  isActive,
  currencyCode,
}: {
  status?: ExpenseLocationStatusWithYield
  budget?: MonthlyBudget
  locationId: string
  walletId?: string
  spent: number
  savingsNet: number
  transferMovement: number
  yieldAmount: number
  periodMonth: string
  isActive: boolean
  currencyCode: string
}) {
  const assigned = Number(budget?.assigned_amount ?? 0)
  const rollover = Number(budget?.rollover_amount ?? 0)
  const total = Number(budget?.total_budget ?? assigned + rollover)
  const available = calculateAvailableBalance({ funded: total, spent, savingsNet, transferIn: transferMovement, yieldAmount })
  const threshold = budget?.alert_threshold_percent === null || budget?.alert_threshold_percent === undefined
    ? undefined
    : Number(budget.alert_threshold_percent)
  const percent = total > 0 ? Math.min((spent / total) * 100, 100) : 0
  const state = !isActive
    ? { label: 'Inactiva', classes: 'bg-black/5 text-ledger-muted' }
    : !status?.category_id
      ? { label: 'Sin categoría', classes: 'bg-amber-100 text-amber-900' }
      : available < 0
        ? { label: rollover < 0 ? 'Déficit arrastrado' : 'Sobre presupuesto', classes: 'bg-red-100 text-red-800' }
        : !status?.budget_assigned
          ? { label: 'Sin presupuesto', classes: 'bg-amber-100 text-amber-900' }
          : { label: 'Lista para gastos', classes: 'bg-ledger-green/10 text-ledger-green' }

  return (
    <section aria-label={`Estado de ${status?.location_name ?? 'la cuenta o bolsillo'}`} className="mt-4 border-y border-black/[0.07]">
      <div className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ledger-muted">Categoría asignada</p>
          <p className="mt-0.5 break-words text-sm font-semibold text-ledger-text [overflow-wrap:anywhere]">{status?.category_name ?? 'Sin asignar'}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${state.classes}`}>{state.label}</span>
      </div>

      <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))]">
        <SummaryMetric label="Presupuesto" value={total} currencyCode={currencyCode} />
        <SummaryMetric label="Gastado" value={spent} currencyCode={currencyCode} />
        <SummaryMetric label="Ahorro neto" value={savingsNet} currencyCode={currencyCode} />
        <SummaryMetric label="Transferencias" value={transferMovement} currencyCode={currencyCode} />
        <SummaryMetric label="Rendimiento estimado" value={yieldAmount} currencyCode={currencyCode} />
        <SummaryMetric label="Disponible" value={available} emphasized currencyCode={currencyCode} />
        <SummaryMetric label="Uso del presupuesto" value={percent} percent />
      </dl>

      <p className="border-t border-black/[0.06] py-2.5 text-xs text-ledger-muted">
        Asignado {formatMoney(assigned, currencyCode)} · {rollover < 0 ? 'Déficit anterior' : 'Sobrante'} {formatMoney(rollover, currencyCode)}
        {threshold !== undefined ? ` · Alerta ${threshold}%` : ''}
      </p>
      {total > 0 && (
        <div className="pb-3">
          <div className="h-1.5 overflow-hidden rounded-full bg-black/5">
            <div className={`h-full rounded-full ${available < 0 ? 'bg-red-700' : threshold !== undefined && percent >= threshold ? 'bg-amber-500' : 'bg-ledger-green'}`} style={{ width: `${percent}%` }} />
          </div>
        </div>
      )}

      {!status?.category_id && <p className="border-t border-black/[0.06] py-2.5 text-xs leading-5 text-ledger-muted">La categoría y el presupuesto se asignan al registrar un ingreso o una transferencia.</p>}
      {status?.category_id && !status.budget_assigned && <p className="border-t border-black/[0.06] py-2.5 text-xs leading-5 text-ledger-muted">Asigna el presupuesto con un ingreso o recibe una transferencia en este destino.</p>}
      {status?.category_id && <form action={updateWalletBudgetThreshold} className="flex flex-wrap items-end gap-3 border-t border-black/[0.06] py-3">
        {walletId ? <input type="hidden" name="wallet_id" value={walletId} /> : <input type="hidden" name="account_id" value={locationId} />}
        <input type="hidden" name="period_month" value={periodMonth} />
        <label className="text-xs text-ledger-muted">Alerta al gastar (%)
          <input type="number" name="alert_threshold_percent" min="0" max="100" step="1" defaultValue={threshold ?? 80} className="ml-2 w-20 rounded-lg border border-black/10 bg-white px-2.5 py-2 text-sm text-ledger-text outline-none focus:border-ledger-green focus:ring-1 focus:ring-ledger-green" />
        </label>
        <button type="submit" className="btn btn-secondary btn-sm">Guardar alerta</button>
      </form>}
    </section>
  )
}

function SummaryMetric({ label, value, emphasized = false, percent = false, currencyCode = 'COP' }: { label: string; value: number; emphasized?: boolean; percent?: boolean; currencyCode?: string }) {
  return <div className="min-w-0 border-t border-black/[0.06] px-3 py-3">
    <dt className="min-h-8 whitespace-normal break-words text-[10px] font-medium leading-4 text-ledger-muted">{label}</dt>
    <dd className={`mt-1 whitespace-normal text-base font-semibold tabular-nums [overflow-wrap:anywhere] ${emphasized ? value < 0 ? 'text-red-700' : 'text-ledger-green' : 'text-ledger-text'}`}>
      {percent ? `${value.toFixed(0)}%` : formatMoney(value, currencyCode)}
    </dd>
  </div>
}

function YieldSettings({
  targetId,
  targetType,
  config,
  rates,
}: {
  targetId: string
  targetType: 'account' | 'wallet'
  config?: YieldConfig
  rates: YieldRate[]
}) {
  return (
    <details className="mt-4 overflow-hidden rounded-xl border border-amber-200/70 bg-amber-50/40">
      <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-ledger-text marker:hidden [&::-webkit-details-marker]:hidden">
        <span className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-sm text-amber-700">%</span>
            Alto rendimiento
          </span>
          <span className="text-xs font-normal text-ledger-muted">{config ? (config.is_active ? 'Activo' : 'Pausado') : 'Sin configurar'}</span>
        </span>
      </summary>
      <div className="border-t border-amber-200/60 bg-white/70 px-4 py-4">
        {!config ? (
          <form action={createYieldConfig} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <input type="hidden" name={`${targetType}_id`} value={targetId} />
            <label className="text-xs font-medium text-ledger-muted">
              Tasa E.A. (%)
              <input name="ea_percent" type="number" min="0" max="100" step="0.0001" required className={inputClass} />
            </label>
            <label className="text-xs font-medium text-ledger-muted">
              Vigente desde
              <input name="start_date" type="date" lang="es-CO" required className={inputClass} />
            </label>
            <button type="submit" className="btn btn-primary btn-sm">Activar</button>
          </form>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-ledger-muted">
                {config.is_active ? 'Generando rendimiento' : 'Rendimiento pausado'} · Desde {config.start_date}
              </span>
              <form action={toggleYieldConfig}>
                <input type="hidden" name="config_id" value={config.id} />
                <input type="hidden" name="is_active" value={(!config.is_active).toString()} />
                <button type="submit" className="btn-link btn-sm">
                  {config.is_active ? 'Pausar' : 'Activar'}
                </button>
              </form>
            </div>
            <ul className="mt-3 divide-y divide-black/5 overflow-hidden rounded-lg border border-black/5 bg-white text-xs text-ledger-muted">
              {rates.map((rate, index) => (
                <li key={rate.id} className="px-3 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs">{index === 0 ? 'Tasa vigente' : 'Tasa histórica'}</span>
                    <div className="flex items-center gap-1">
                      <details className="w-full">
                        <summary className="btn-link btn-sm cursor-pointer list-none [&::-webkit-details-marker]:hidden">Editar</summary>
                        <form action={updateYieldRate} className="mt-2 grid gap-2 border-t border-black/5 pt-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                          <input type="hidden" name="rate_id" value={rate.id} />
                          <label className="text-xs text-ledger-muted">
                            Tasa E.A. (%)
                            <input name="ea_percent" type="number" min="0" max="100" step="0.0001" defaultValue={rate.ea_percent} required className={inputClass} />
                          </label>
                          <label className="text-xs text-ledger-muted">
                            Vigente desde
                            <input name="valid_from" type="date" lang="es-CO" min={config.start_date} defaultValue={rate.valid_from} required className={inputClass} />
                          </label>
                          <button type="submit" className="btn btn-secondary btn-sm">Guardar</button>
                        </form>
                      </details>
                      <form action={deleteYieldRate}>
                        <input type="hidden" name="rate_id" value={rate.id} />
                        <button type="submit" className="btn-link-danger btn-sm">Eliminar</button>
                      </form>
                    </div>
                  </div>
                  <div className="mt-2 font-medium text-ledger-text">E.A. {Number(rate.ea_percent).toFixed(4)}% · {rate.valid_from}</div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </details>
  )
}
