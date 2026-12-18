'use client'

import { useEffect } from 'react'

/** A plain left click on a link, which the browser would follow by itself. */
function isPlainClick(event: MouseEvent) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
  )
}

/**
 * Makes every link that leaves `stay` (a path such as `/design`) load the next page in full,
 * instead of through the client router. It listens on the window before React sees the click, and
 * holds back only React's handlers: the browser still follows the link. Renders nothing.
 */
export function FullPageLinks({ stay }: { stay: string }) {
  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (!isPlainClick(event) || !(event.target instanceof Element)) return
      const link = event.target.closest('a[href]')
      if (!(link instanceof HTMLAnchorElement)) return
      // Any link marked `aria-current="page"` is left to its own handlers, such as a tab that scrolls
      // to the top. One that points to another page than this one would then go through the client router.
      if (link.getAttribute('aria-current') === 'page') return
      if ((link.target && link.target !== '_self') || link.hasAttribute('download')) return
      const url = new URL(link.href, window.location.href)
      if (url.origin !== window.location.origin) return
      if (url.pathname === stay || url.pathname.startsWith(`${stay}/`)) return
      event.stopPropagation()
    }
    window.addEventListener('click', onClick, { capture: true })
    return () => window.removeEventListener('click', onClick, { capture: true })
  }, [stay])

  return null
}
