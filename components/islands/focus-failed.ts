/**
 * Puts focus on the field that didn't send, so the reader can fix it and hears why. Focus that
 * has moved elsewhere on the page stays there.
 */
export function focusFailed(field: HTMLTextAreaElement) {
  const active = document.activeElement
  if (!active || active === document.body || field.form?.contains(active)) field.focus()
}
