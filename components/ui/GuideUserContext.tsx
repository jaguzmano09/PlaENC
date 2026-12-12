'use client'

import { createContext, useContext, useEffect, type ReactNode } from 'react'

const GuideUserContext = createContext<{ userId: string; isNew: boolean } | null>(null)

export function GuideUserProvider({ userId, isNew, children }: { userId: string; isNew: boolean; children: ReactNode }) {
  useEffect(() => {
    if (!userId || !isNew) return
    try { localStorage.setItem(`plaenc:guide-new-user:${userId}`, '1') } catch { /* Guidance remains optional when storage is unavailable. */ }
  }, [userId, isNew])
  return <GuideUserContext.Provider value={{ userId, isNew }}>{children}</GuideUserContext.Provider>
}

export function useGuideUser() {
  return useContext(GuideUserContext)
}
