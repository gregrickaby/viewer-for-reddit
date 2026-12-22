'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { useEffect, useRef } from 'react'

function openPopovers() {
  return document.querySelectorAll<HTMLElement>('[popover="auto"]:popover-open')
}

/**
 * Closes open popovers (the account menu, the sidebar panel, the sort and View menus) after a
 * client navigation, including one that changes only the query: the menus live in the persistent
 * layout or link to the page they are on, so without this they would stay open over the new
 * page. It also closes a popover on a plain left click on a link inside it, which changes
 * nothing when the link points at the page already shown. Clicks with a modifier key, the
 * middle button, or a link that opens a new tab leave the popover open. The link still
 * navigates. Manual popovers (the toaster) stay open. Renders nothing.
 */
export function PopoverDismiss() {
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const location = `${pathname}?${search}`

  const shown = useRef(location)

  useEffect(() => {
    // Not on mount: a menu works before the script does, and may already be open.
    if (shown.current === location) return
    shown.current = location
    for (const popover of openPopovers()) popover.hidePopover()
  }, [location])

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return
      }
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!link || link.getAttribute('target') === '_blank') return
      for (const popover of openPopovers()) {
        if (popover.contains(link)) popover.hidePopover()
      }
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  return null
}
