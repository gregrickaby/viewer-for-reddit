/**
 * Focus for a keyboard reader once the row holding `element` is gone: the next row's link, else
 * the previous one's, else the list's section. Without it focus falls back to the top of the page.
 * A reader whose focus is elsewhere has moved on, and keeps it. The page never scrolls to follow
 * focus, so a reader who scrolled away stays there.
 */
export function focusAfterRow(element: Element | null) {
  const row = element?.closest('li')
  const active = document.activeElement
  if (active && active !== document.body && !row?.contains(active)) return
  const link = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector('a')
  if (link) return link.focus({ preventScroll: true })
  const section = row?.closest('section')
  if (section) {
    section.tabIndex = -1
    section.focus({ preventScroll: true })
  }
}
