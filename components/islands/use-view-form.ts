'use client'

import { setFeedView } from '@/app/actions/settings'

import { useEnhancedForm } from './use-enhanced-form'

/** Closes the popover panel with this id if it is open. */
function closePanel(id: string) {
  const panel = document.getElementById(id)
  try {
    if (panel?.matches(':popover-open')) panel.hidePopover()
  } catch {
    // A browser without popovers has no panel to close.
  }
}

/**
 * The form props of a Card or Compact row in a menu panel: the row posts to `setFeedView`, and
 * once that succeeds the panel with `panelId` closes.
 */
export function useViewForm(panelId: string) {
  const { formProps } = useEnhancedForm(setFeedView, {
    optimistic: () => {},
    settled: (result) => {
      if (result.ok) closePanel(panelId)
    },
  })
  return formProps
}
