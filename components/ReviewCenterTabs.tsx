import Link from 'next/link'

const sections = [
  { href: '/revision', label: 'Por revisar' },
  { href: '/reglas', label: 'Sugerencias' },
  { href: '/correo', label: 'Correo' },
  { href: '/revision/telegram', label: 'Telegram' },
] as const

export function ReviewCenterTabs({ current }: { current: typeof sections[number]['href'] }) {
  return <nav aria-label="Secciones del centro de revisión" className="mt-5 flex flex-wrap gap-2 rounded-2xl border border-ledger-line bg-ledger-paper/80 p-2">
    {sections.map(({ href, label }) => <Link key={href} href={href} aria-current={current === href ? 'page' : undefined} className={`flex min-h-11 flex-1 items-center justify-center rounded-xl px-1 py-2 text-center text-xs sm:text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ledger-green ${current === href ? 'bg-ledger-green text-white' : 'text-ledger-text hover:bg-ledger-green/10'}`}>{label}</Link>)}
  </nav>
}
