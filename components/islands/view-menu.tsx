'use client'

import { ViewMenu as ViewMenuView } from '@/components/design/ui/dropdown-menu'
import { useViewForm } from '@/components/islands/hooks/use-view-form'

const PANEL_ID = 'feed-view'

/**
 * The View menu on the saved view. A row posts a plain form to the Server Action, so it works
 * without JavaScript, where the reload closes the panel. With JavaScript the action runs in a
 * transition: the panel closes when it succeeds, and a failure, including a dropped connection,
 * shows a toast with the panel still open.
 */
export function ViewMenu({ current }: { current: 'card' | 'compact' }) {
  const formProps = useViewForm(PANEL_ID)
  return (
    <ViewMenuView
      action={formProps.action}
      current={current}
      id={PANEL_ID}
      onSubmit={formProps.onSubmit}
    />
  )
}
