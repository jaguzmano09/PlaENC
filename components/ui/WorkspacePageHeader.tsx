import type { ReactNode } from 'react'
import { CoffeeContourMark } from '@/components/brand/CoffeeOriginArt'

type WorkspacePageHeaderProps = {
  guide?: string[]
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  context?: ReactNode
  motif?: boolean
  tone?: 'default' | 'critical'
}

export function WorkspacePageHeader({
  guide,
  title,
  description,
  actions,
  context,
  motif = true,
  tone = 'default',
}: WorkspacePageHeaderProps) {
  return (
    <>
    <header className={`workspace-page-heading workspace-page-heading--${tone}${motif ? '' : ' workspace-page-heading--no-motif'}`}>
      <div className="workspace-page-heading__main">
        <div className="workspace-page-heading__copy">
          <h1 className="workspace-page-heading__title">{title}</h1>
          {description && <p className="workspace-page-heading__description">{description}</p>}
        </div>
        {actions && <div className="workspace-page-heading__actions">{actions}</div>}
      </div>
      {context && <div className="workspace-page-heading__context">{context}</div>}
      {motif && (
        <CoffeeContourMark className="workspace-page-heading__motif" />
      )}
    </header>
    {guide && (
      <details className="my-2 rounded-xl border border-ledger-line bg-ledger-paper/80 px-4 text-sm text-ledger-text">
        <summary className="cursor-pointer py-3 font-semibold text-ledger-green">¿Cómo se usa?</summary>
        <ol className="list-decimal space-y-2 pb-4 pl-5 leading-6 marker:font-semibold marker:text-ledger-green">
          {guide.map(step => <li key={step}>{step}</li>)}
        </ol>
      </details>
    )}
    </>
  )
}
