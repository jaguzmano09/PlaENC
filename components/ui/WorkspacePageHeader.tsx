import type { ReactNode } from 'react'
import { CoffeeContourMark } from '@/components/brand/CoffeeOriginArt'
import { InteractiveGuide } from '@/components/ui/InteractiveGuide'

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
    {guide && <InteractiveGuide steps={guide} />}
    </>
  )
}
