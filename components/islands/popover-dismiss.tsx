'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'

/**
 * Closes open popovers (the account menu, the mobile nav drawer) after a
 * client navigation. They live in the persistent layout, so without this they
 * would stay open over the new page. Manual popovers (the toaster) stay open.
 * Renders nothing.
 */
export function PopoverDismiss() {
  const pathname = usePathname()

  useEffect(() => {
    for (const popover of document.querySelectorAll<HTMLElement>('[popover="auto"]:popover-open')) {
      popover.hidePopover()
    }
  }, [pathname])

  return null
}
