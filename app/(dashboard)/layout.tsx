import { CoffeePageBackdrop } from '@/components/brand/CoffeePageBackdrop'
import type { ReactNode } from 'react'
import { createClient } from '@/lib/supabase/server'
import { SidebarMenu } from '@/components/SidebarMenu'

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = user
    ? await supabase.from('user_profiles').select('role').eq('user_id', user.id).maybeSingle()
    : { data: null }

  return (
    <div className="coffee-page-shell min-h-screen bg-ledger-paper">
      <CoffeePageBackdrop />
      <SidebarMenu userEmail={user?.email} isAdmin={profile?.role === 'admin'} />
      <main id="main-content" className="workspace-content mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        {children}
      </main>
    </div>
  )
}
