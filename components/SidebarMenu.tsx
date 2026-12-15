'use client'
import { Logo } from '@/components/Logo'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { SignOutButton } from '@/components/SignOutButton'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { NAV_ITEMS } from '@/lib/nav-items'

export function SidebarMenu({ userEmail, isAdmin = false, reviewCount = 0 }: { userEmail?: string; isAdmin?: boolean; reviewCount?: number }) {
  const [open, setOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const pathname = usePathname()
  const brandClassName = 'absolute left-1/2 flex min-h-11 -translate-x-1/2 items-center gap-2 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ledger-green'
  const brandContent = <><Logo className="h-10 w-10 shrink-0" /><span className="whitespace-nowrap font-serif text-lg font-semibold tracking-tight text-ledger-text sm:text-xl">PlaENC{pathname !== '/' && <span className="block font-sans text-xs font-medium tracking-normal text-ledger-muted lg:hidden">Ir al resumen</span>}</span></>
  const navItems = isAdmin ? [...NAV_ITEMS, { href: '/admin', label: 'Administración' }] : NAV_ITEMS

  const closeMenu = useCallback(() => {
    setOpen(false)
    requestAnimationFrame(() => menuButtonRef.current?.focus())
  }, [])

  useEffect(() => {
    if (!open) return
    const previousBodyOverflow = document.body.style.overflow
    const previousDocumentOverflow = document.documentElement.style.overflow
    const previousBodyOverscroll = document.body.style.overscrollBehavior
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    document.body.style.overscrollBehavior = 'none'
    closeButtonRef.current?.focus()

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeMenu()
        return
      }
      if (event.key !== 'Tab') return

      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )
      if (!focusable?.length) {
        event.preventDefault()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousBodyOverflow
      document.documentElement.style.overflow = previousDocumentOverflow
      document.body.style.overscrollBehavior = previousBodyOverscroll
    }
  }, [open, closeMenu])

  return (
    <header className="sticky top-0 z-50 w-full border-b border-ledger-line bg-ledger-paper">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:text-ledger-green">
        Saltar al contenido
      </a>
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <button
          ref={menuButtonRef}
          onClick={() => setOpen(true)}
          aria-label="Abrir menú"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls="primary-navigation-drawer"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-ledger-line bg-white p-2.5 text-ledger-text transition hover:border-ledger-green/40 hover:bg-ledger-green/5 focus:outline-none focus:ring-2 focus:ring-ledger-green/30 lg:hidden"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M3 5h12M3 9h12M3 13h12" strokeLinecap="round" />
          </svg>
        </button>
        {pathname === '/' ? <span className={brandClassName}>{brandContent}</span> : <Link href="/" aria-label="Ir al resumen" className={brandClassName}>{brandContent}</Link>}
        <div className="ml-auto hidden items-center gap-2 lg:flex">
          <span className="text-xs font-semibold text-ledger-muted">Espacio personal</span>
          <SignOutButton />
        </div>
      </div>
      <nav aria-label="Navegación principal" className="mx-auto hidden max-w-7xl items-center gap-1 overflow-x-auto px-6 pb-3 lg:flex lg:px-8">
        {navItems.map((item) => {
          const isActive = item.href === '/revision' ? ['/revision', '/revision/telegram', '/reglas', '/correo'].includes(pathname) : item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
          return (
            <a
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-ledger-green/30 ${
                isActive
                  ? 'bg-ledger-green/10 text-ledger-green'
                  : 'text-ledger-muted hover:bg-ledger-green/5 hover:text-ledger-green'
              }`}
            >
              {item.label}{item.href === '/revision' && reviewCount > 0 && <span className="ml-2 rounded-full bg-ledger-green px-2 py-0.5 text-xs text-white" aria-label={`${reviewCount} por revisar`}>{reviewCount}</span>}
            </a>
          )
        })}
      </nav>

      {open && createPortal(
      <div className="primary-navigation-backdrop fixed inset-0 z-[60] bg-black/35" onClick={closeMenu}>
          <div
            ref={dialogRef}
            id="primary-navigation-drawer"
            role="dialog"
            aria-modal={open ? true : undefined}
            aria-labelledby="primary-navigation-title"
            className="primary-navigation-drawer fixed left-0 top-0 z-[61] flex w-80 max-w-[88vw] flex-col overflow-y-auto overscroll-contain border-r border-black/[0.08] bg-ledger-paper p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Logo className="h-8 w-8 shrink-0" />
                <span id="primary-navigation-title" className="font-serif text-lg text-ledger-text">Menú</span>
              </div>
              <button ref={closeButtonRef} onClick={closeMenu} aria-label="Cerrar menú" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-ledger-line bg-white/70 text-ledger-muted transition hover:bg-white hover:text-ledger-text focus:outline-none focus:ring-2 focus:ring-ledger-green/30">
                <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <path d="m4 4 10 10M14 4 4 14" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <div className="mt-2 h-1 w-10 rounded-full bg-ledger-green" />

            <nav aria-label="Navegación principal" className="mt-7 flex flex-col gap-1.5">
              {navItems.map((item) => {
                const isActive = item.href === '/revision' ? ['/revision', '/revision/telegram', '/reglas', '/correo'].includes(pathname) : item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
                return (
                <a
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={closeMenu}
                  className={`flex min-h-11 items-center justify-between rounded-xl border px-3.5 py-3 text-sm font-medium transition ${
                    isActive
                      ? 'border-ledger-green/15 bg-ledger-green/10 text-ledger-green'
                      : 'border-transparent text-ledger-text hover:border-ledger-green/15 hover:bg-ledger-green/10 hover:text-ledger-green'
                  }`}
                >
                  <span>{item.label}{item.href === '/revision' && reviewCount > 0 && <span className="ml-2 rounded-full bg-ledger-green px-2 py-0.5 text-xs text-white" aria-label={`${reviewCount} por revisar`}>{reviewCount}</span>}</span>
                  {isActive && <span className="h-1.5 w-1.5 rounded-full bg-ledger-green" aria-hidden="true" />}
                </a>
                )
              })}
            </nav>

            <div className="mt-auto border-t border-black/10 pt-4">
              {userEmail && <p className="truncate text-xs text-ledger-muted">{userEmail}</p>}
              <div className="mt-2"><SignOutButton /></div>
            </div>
          </div>
      </div>, document.body)}
    </header>
  )
}
