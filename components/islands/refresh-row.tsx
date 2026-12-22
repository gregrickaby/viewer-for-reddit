'use client'

import { useSyncExternalStore } from 'react'

import { MenuItem } from '@/components/design/ui/menu'
import { isPostOpen, watchPostOpen } from '@/components/islands/post-open'
import { askForRefresh, pullRead, watchPullReads } from '@/lib/browser/pull-refresh'

/** A section coming or going, or a post opening over them. */
function watch(onChange: () => void) {
  const stopReads = watchPullReads(onChange)
  const stopPost = watchPostOpen(onChange)
  return () => {
    stopReads()
    stopPost()
  }
}

/** The page the server sends has no row. */
function notOnServer() {
  return false
}

/** Whether what is on screen has something a pull would read. */
function hasRead() {
  return pullRead(isPostOpen()) !== null
}

/**
 * Refresh in the account menu, for people who can't pull: it reads what a pull reads
 * (`PullToRefresh`). A page with nothing to read again has no row, and neither does the page
 * the server sends, so there is none without JavaScript.
 *
 * @summary the account menu's Refresh row
 */
export function RefreshRow({ menuId }: { menuId: string }) {
  const shown = useSyncExternalStore(watch, hasRead, notOnServer)
  if (!shown) return null
  return (
    <MenuItem
      icon="replay"
      onClick={() => {
        // Closing from inside puts focus back on the menu's button.
        document.getElementById(menuId)?.hidePopover()
        askForRefresh()
      }}
    >
      Refresh
    </MenuItem>
  )
}
