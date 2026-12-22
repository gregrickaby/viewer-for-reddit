/**
 * Focus for a keyboard reader once the row holding `element` is gone: the next row's link, else
 * the previous one's, else the list's section. Without it focus falls back to the top of the page.
 */
export function focusAfterRow(element: Element | null) {
  const row = element?.closest('li')
  const link = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector('a')
  if (link) return link.focus()
  const section = row?.closest('section')
  if (section) {
    section.tabIndex = -1
    section.focus()
  }
}
