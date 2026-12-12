'use client'

import { createContext, useContext, type ReactNode } from 'react'

type Guide = { route: string; step: number; seen: boolean; dismissed: boolean }
const GuideUserContext = createContext<{ userId: string; isNew: boolean; guides: Guide[] } | null>(null)

export function GuideUserProvider({ userId, isNew, guides, children }: { userId: string; isNew: boolean; guides: Guide[]; children: ReactNode }) {
  return <GuideUserContext.Provider value={{ userId, isNew, guides }}>{children}</GuideUserContext.Provider>
}

export function useGuideUser() {
  return useContext(GuideUserContext)
}
