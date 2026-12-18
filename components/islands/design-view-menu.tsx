'use client'

import { setFeedView } from '@/app/actions/settings'
import { ViewMenu } from '@/components/design/dropdown-menu'

import { useEnhancedForm } from './use-enhanced-form'

const PANEL_ID = 'feed-view'

/** Closes the View menu's panel if it is open. */
function closePanel() {
  const panel = document.getElementById(PANEL_ID)
  try {
    if (panel?.matches(':popover-open')) panel.hidePopover()
  } catch {
    // A browser without popovers has no panel to close.
  }
}

/**
 * The View menu on the saved view. A row posts a plain form to the Server Action, so it works
 * without JavaScript, where the reload closes the panel. With JavaScript the action runs in a
 * transition: the panel closes when it succeeds, and a failure, including a dropped connection,
 * shows a toast with the panel still open.
 */
export function DesignViewMenu({ current }: { current: 'card' | 'compact' }) {
  const { formProps } = useEnhancedForm(setFeedView, {
    optimistic: () => {},
    settled: (result) => {
      if (result.ok) closePanel()
    },
  })
  return (
    <ViewMenu
      action={formProps.action}
      current={current}
      id={PANEL_ID}
      onSubmit={formProps.onSubmit}
    />
  )
}
