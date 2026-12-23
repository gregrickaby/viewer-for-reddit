type Step = 'nextElementSibling' | 'previousElementSibling'

/** Focuses the nearest link in the rows that way, if one there can take focus. */
function focusLink(row: Element | null | undefined, step: Step): boolean {
  for (let other = row?.[step]; other; other = other[step]) {
    for (const link of other.querySelectorAll('a')) {
      link.focus({ preventScroll: true })
      if (document.activeElement === link) return true
    }
  }
  return false
}

/**
 * Focus for a keyboard reader once the row holding `element` is gone: the nearest later row's
 * link, else the nearest earlier one's, else the list's section. A row with no link that can take
 * focus is passed over. Without this, focus falls back to the top of the page. A reader whose
 * focus is elsewhere has moved on, and keeps it. The page never scrolls to follow focus, so a
 * reader who scrolled away stays there.
 */
export function focusAfterRow(element: Element | null) {
  const row = element?.closest('li')
  const active = document.activeElement
  if (active && active !== document.body && !row?.contains(active)) return
  if (focusLink(row, 'nextElementSibling') || focusLink(row, 'previousElementSibling')) return
  const section = row?.closest('section')
  if (section) {
    section.tabIndex = -1
    section.focus({ preventScroll: true })
  }
}
