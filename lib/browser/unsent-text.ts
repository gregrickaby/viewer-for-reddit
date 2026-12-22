const TEXT_INPUTS =
  'input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="url"], input[type="tel"], input[type="password"], input[type="number"]'

/**
 * Whether a text box or editor under `root` holds text the person hasn't sent. `counts` can leave
 * fields out.
 */
export function holdsUnsentText(
  root: ParentNode = document,
  counts: (field: Element) => boolean = () => true,
): boolean {
  for (const field of root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    `textarea, ${TEXT_INPUTS}`,
  )) {
    if (field.value !== field.defaultValue && counts(field)) return true
  }
  for (const editor of root.querySelectorAll<HTMLElement>(
    '[contenteditable]:not([contenteditable="false"])',
  )) {
    if ((editor.textContent ?? '').trim() !== '' && counts(editor)) return true
  }
  return false
}
