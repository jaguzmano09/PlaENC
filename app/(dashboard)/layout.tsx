import { CoffeePageBackdrop } from '@/components/brand/CoffeePageBackdrop'
import type { ReactNode } from 'react'
import { createClient } from '@/lib/supabase/server'
import { SidebarMenu } from '@/components/SidebarMenu'
import { currentYearMonth, yearMonthToDate } from '@/lib/date-utils'

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = user
    ? await supabase.from('user_profiles').select('role').eq('user_id', user.id).maybeSingle()
    : { data: null }
  const [transactions, rollovers] = user ? await Promise.all([
    supabase.from('transactions').select('id', { count: 'exact', head: true }).in('status', ['pendiente_revision', 'duplicado']),
    supabase.from('budget_rollover_reviews').select('id', { count: 'exact', head: true }).eq('status', 'pending').eq('target_period_month', yearMonthToDate(currentYearMonth())).neq('amount', 0),
  ]) : [{ count: 0 }, { count: 0 }]
  const reviewCount = (transactions.count ?? 0) + (rollovers.count ?? 0)

  return (
    <div className="coffee-page-shell min-h-screen bg-ledger-paper">
      <CoffeePageBackdrop />
      <SidebarMenu userEmail={user?.email} isAdmin={profile?.role === 'admin'} reviewCount={reviewCount} />
      <main id="main-content" className="workspace-content mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        {children}
      </main>
    </div>
  )
}
