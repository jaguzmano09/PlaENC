'use client'

import { useState, type ReactNode } from 'react'

type Panel = { id: string; title: string; hint: string; content: ReactNode }

const paths: Record<string, string> = {
  position: 'M12 4v16M4 12h16',
  csv: 'M5 3h10l4 4v14H5zM9 13l3 3 3-3M12 9v7',
  trade: 'M4 7h16l-4-4M20 17H4l4 4',
  history: 'M3 3v18h18M6 16l5-6 4 3 6-8',
  holdings: 'M10 3a9 9 0 1 0 11 11H10zM14 3v7h7a9 9 0 0 0-7-7Z',
  imported: 'M4 19h16M12 3v12M7 10l5 5 5-5',
  records: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3',
}

export function PortfolioPanels({ panels, initial, actions = false }: {
  panels: Panel[]; initial?: string; actions?: boolean
}) {
  const [active, setActive] = useState(initial ?? (actions ? '' : panels[0]?.id))
  const current = panels.find(panel => panel.id === active) ?? (actions ? undefined : panels[0])
  const title = actions ? 'Gestionar inversiones' : 'Explorar el portafolio'
  return <section id={actions ? 'portfolio-tools' : 'manual-activity'} aria-label={title}
    className="scroll-mt-24 min-w-0 [overflow-wrap:anywhere]">
    {!actions && <h2 className="mb-3 font-serif text-2xl">{title}</h2>}
    <div role="group" aria-label={title} className={actions
      ? 'grid gap-2 sm:grid-cols-3'
      : 'grid grid-cols-2 gap-2 sm:flex sm:flex-wrap'}>
      {panels.map(({id,title,hint}) => {
        const selected = current?.id === id
        return <button key={id} type="button" aria-controls={'view-' + id}
          aria-expanded={selected} onClick={() => setActive(actions && selected ? '' : id)}
          className={`flex min-w-0 items-center gap-2 rounded-xl border px-3 py-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ledger-green motion-reduce:transition-none ${selected ? 'border-ledger-green bg-ledger-green text-white' : 'border-ledger-line bg-ledger-paper/70 text-ledger-text hover:border-ledger-green'} ${actions ? '' : 'sm:flex-1'}`}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
            className={`h-5 w-5 shrink-0 ${selected ? '' : id === 'trade' || id === 'records' ? 'text-[#9b4834]' : id === 'csv' || id === 'holdings' ? 'text-[#946116]' : 'text-ledger-green'}`}><path d={paths[id]} /></svg>
          <span><span className="block text-sm font-semibold">{title}</span>
            {actions && <span className="mt-0.5 block text-xs">{hint}</span>}
          </span>
        </button>
      })}
    </div>
    {panels.map(panel => <div key={panel.id} id={'view-' + panel.id} hidden={current?.id !== panel.id}>
      {(actions || current?.id === panel.id || panel.id === 'holdings') && <div className="surface-card mt-3 min-w-0 p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-ledger-line pb-3">
          <div><h3 className="font-serif text-xl">{panel.title}</h3>
            {!actions && <p className="mt-1 text-sm text-ledger-muted">{panel.hint}</p>}
          </div>
          {actions && <button type="button" className="btn btn-secondary" onClick={() => {
            document.querySelector<HTMLButtonElement>('[aria-controls="view-' + panel.id + '"]')?.focus()
            setActive('')
          }}>Cerrar</button>}
        </div>
        {panel.content}
      </div>}
    </div>)}
  </section>
}
