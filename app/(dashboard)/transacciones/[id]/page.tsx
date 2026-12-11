import { notFound } from 'next/navigation'
import { WorkspacePageHeader } from '@/components/ui/WorkspacePageHeader'
import { createClient } from '@/lib/supabase/server'
import { getExpenseLocationStatusesWithYield } from '@/lib/data/expense-location-status'
import { yearMonthToDate } from '@/lib/date-utils'
import { getDailyCopReferenceRates } from '@/lib/finance/exchange-rates'
import { EditTransaccionForm } from './EditTransaccionForm'

export default async function TransaccionDetallePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ error?: string }>
}) {
  const { id } = await params
  const { error } = await searchParams
  const supabase = await createClient()

  const { data: transaction, error: transactionError } = await supabase.from('transactions').select('*').eq('id', id).maybeSingle()
  if (transactionError) throw new Error('Transaction could not be loaded')
  if (!transaction) notFound()

  const periodMonth = yearMonthToDate(transaction.occurred_at.slice(0, 7))
  const [{ data: categories, error: categoriesError }, { data: accounts, error: accountsError }, { data: wallets, error: walletsError }, locationStatuses] = await Promise.all([
    supabase.from('categories').select('id, name').eq('is_active', true).order('name'),
    supabase.from('accounts').select('id, name, category_id, has_wallets, currency_code').eq('is_active', true).order('name'),
    supabase.from('wallets').select('id, name, account_id, category_id').eq('is_active', true).order('name'),
    getExpenseLocationStatusesWithYield(supabase, periodMonth),
  ])
  if (categoriesError || accountsError || walletsError) throw new Error('Transaction editor data could not be loaded')
  const initialCopRates = await getDailyCopReferenceRates((accounts ?? []).map((account) => account.currency_code), transaction.occurred_at.slice(0, 10))
  if (transaction.source_cop_rate && transaction.source_cop_rate_date) initialCopRates[accounts?.find((account) => account.id === transaction.account_id)?.currency_code ?? ''] = {
    currencyCode: accounts?.find((account) => account.id === transaction.account_id)?.currency_code ?? '',
    rateToCop: Number(transaction.source_cop_rate),
    rateDate: transaction.source_cop_rate_date,
    source: transaction.source_cop_rate_source === 'manual' ? 'manual' : 'frankfurter_reference',
  }
  if (transaction.destination_cop_rate && transaction.destination_cop_rate_date && transaction.destination_account_id) {
    const destinationCurrency = accounts?.find((account) => account.id === transaction.destination_account_id)?.currency_code ?? ''
    initialCopRates[destinationCurrency] = {
      currencyCode: destinationCurrency,
      rateToCop: Number(transaction.destination_cop_rate),
      rateDate: transaction.destination_cop_rate_date,
      source: transaction.destination_cop_rate_source === 'manual' ? 'manual' : 'frankfurter_reference',
    }
  }

  return (
    <div className="max-w-lg">
      <WorkspacePageHeader title="Editar transacción" description="Actualiza los datos del movimiento y revisa sus asignaciones." />
      <EditTransaccionForm
        transaction={transaction}
        categories={categories ?? []}
        accounts={accounts ?? []}
        wallets={wallets ?? []}
        initialPeriodMonth={periodMonth}
        locationStatuses={locationStatuses}
        error={error}
        initialCopRates={initialCopRates}
      />
    </div>
  )
}
