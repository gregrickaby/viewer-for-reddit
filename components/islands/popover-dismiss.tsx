'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { useEffect } from 'react'

function openPopovers() {
  return document.querySelectorAll<HTMLElement>('[popover="auto"]:popover-open')
}

/**
 * Closes open popovers (the account menu, the mobile nav drawer) after a
 * client navigation. They live in the persistent layout, so without this they
 * would stay open over the new page. Manual popovers (the toaster) stay open.
 * Renders nothing.
 *
 * `queryLinks` is for a page whose menus link to the same path with another query: it also
 * closes them when only the query changes, and on a plain left click on a link inside one, which
 * changes nothing when the link points at the page already shown. Clicks with a modifier key,
 * the middle button, or a link that opens a new tab leave the menu open. The link still
 * navigates.
 */
export function PopoverDismiss({ queryLinks = false }: { queryLinks?: boolean }) {
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const location = queryLinks ? `${pathname}?${search}` : pathname

  useEffect(() => {
    for (const popover of openPopovers()) popover.hidePopover()
  }, [location])

  useEffect(() => {
    if (!queryLinks) return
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
  }, [queryLinks])

  return null
}
