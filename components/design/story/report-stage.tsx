import type { ReactNode } from 'react'

import { MenuStage } from '@/components/design/story/menu-stage'
import { Action } from '@/components/design/ui/action'

/**
 * A stage for a panel that has no trigger of its own: a Report button at the end of a row, which
 * opens the panel with the given id, as the Report row of the Options menu will.
 */
export function ReportStage({ children, id }: { children: ReactNode; id: string }) {
  return (
    <MenuStage>
      <Action aria-label="Report this post" icon="report" place="post" popoverTarget={id} />
      {children}
    </MenuStage>
  )
}
