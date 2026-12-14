import { createHash } from 'node:crypto'
import { createClient } from '@/lib/supabase/server'
import { buildDestinationPatterns } from './destination-suggestions'

export async function loadSuggestionsForOwner(db: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const [history, prefs, accounts, wallets] = await Promise.all([
    db.from('transactions').select('description,type,account_id,wallet_id').eq('user_id', userId)
      .eq('status', 'confirmada').in('type', ['Gasto', 'Ingreso']).not('description', 'is', null)
      .order('occurred_at', { ascending: false }).order('id').limit(1000),
    db.from('destination_preferences').select('*').eq('user_id', userId),
    db.from('accounts').select('id,name,has_wallets,currency_code').eq('user_id', userId).eq('is_active', true).order('name'),
    db.from('wallets').select('id,name,account_id').eq('user_id', userId).eq('is_active', true).order('name'),
  ])
  if (!history.data || !prefs.data || !accounts.data || !wallets.data) return { patterns: [], locations: [], unavailable: true }
  const locations = accounts.data.flatMap(account => {
    const pockets = account.has_wallets ? wallets.data.filter(w => w.account_id === account.id) : [null]
    return pockets.map(w => ({
      target: w ? 'wallet:' + w.id : 'account:' + account.id,
      accountId: account.id, walletId: w?.id ?? null,
      label: account.name + (w ? ' / ' + w.name : '') + ' · ' + account.currency_code,
    }))
  })
  const patterns = buildDestinationPatterns(history.data, true).map(item => {
    const key = createHash('sha256').update([userId, item.type, item.description].join(':')).digest('hex')
    const pref = prefs.data.find(p => p.pattern_key === key)
    const location = locations.find(l => pref?.destination ? l.target === pref.destination :
      l.accountId === item.accountId && l.walletId === item.walletId)
    return { ...item, ...location, key, paused: !!pref?.paused, custom: !!pref?.destination,
      hidden: !!item.blocked && !pref, blocked: !!pref?.paused || !location || !!item.blocked }
  })
  return { patterns, locations, unavailable: false }
}

export async function loadSuggestions() {
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return { patterns: [], locations: [], unavailable: true }
  return loadSuggestionsForOwner(db, user.id)
}
