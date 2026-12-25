'use client'

/** What a click in a header belongs to instead, such as the author's link: it keeps its own job. */
const CONTROLS =
  'a, button, summary, input, select, textarea, label, [role="button"], [tabindex], [contenteditable]'

/** Folds or opens the one comment whose header was clicked, never its parent or a reply. */
function fold(event: Event) {
  if (event.defaultPrevented) return
  const target = event.target as Element
  const header = target.closest('article > header')
  if (!header) return
  const control = target.closest(CONTROLS)
  if (control && header.contains(control)) return
  // A drag across the header to copy from it ends in a click too.
  const selection = window.getSelection()
  if (selection && !selection.isCollapsed && selection.getRangeAt(0).intersectsNode(header)) return
  const details = header.parentElement!.querySelector<HTMLDetailsElement>(':scope > details')
  if (details) details.open = !details.open
}

/**
 * Put right after a list of comments. A click on the header of any comment in it, one added later
 * included, then folds or opens that comment. It is a shortcut for the pointer: the fold circle
 * stays the control for the keyboard and screen readers.
 *
 * @summary folds a comment when its header is clicked
 */
export function FoldPress() {
  return (
    <span
      hidden
      ref={(marker) => {
        const list = marker?.previousElementSibling
        if (!list) return
        list.addEventListener('click', fold)
        return () => list.removeEventListener('click', fold)
      }}
    />
  )
}
