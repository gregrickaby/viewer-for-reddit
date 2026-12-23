/** The other rows, nearest first: the later ones, then the earlier ones going back. */
function rowsAround(row: Element): Element[] {
  const section = row.closest('section')
  // A feed appends its later pages in a second list. Lists inside a row hold no rows.
  const rows = section
    ? [...section.querySelectorAll('li')].filter((item) => !item.parentElement?.closest('li'))
    : [...(row.parentElement?.children ?? [])]
  const at = rows.indexOf(row)
  return [...rows.slice(at + 1), ...rows.slice(0, at).reverse()]
}

/** Focuses the first link in `rows` that can take focus, if any can. */
function focusLink(rows: Element[]): boolean {
  for (const row of rows) {
    for (const link of row.querySelectorAll('a')) {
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
  if (row && focusLink(rowsAround(row))) return
  const section = row?.closest('section')
  if (section) {
    section.tabIndex = -1
    section.focus({ preventScroll: true })
  }
}
