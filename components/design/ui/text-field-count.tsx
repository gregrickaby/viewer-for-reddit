'use client'

import { useSyncExternalStore } from 'react'

interface TextFieldCountProps {
  /** The id of the field to count. */
  fieldId: string
  /** The count's own id, which the field lists in `aria-describedby`. */
  id: string
  max: number
  /**
   * The field's controlled value. The count doesn't read it, because it counts the field itself,
   * but passing it makes the count render again whenever a parent sets or clears the value in
   * code, which fires no event.
   */
  value?: unknown
  className?: string
}

/** The length of the field's text, or -1 where there is no field yet: on the server and while hydrating. */
function lengthOf(fieldId: string) {
  const field = document.getElementById(fieldId)
  return field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
    ? field.value.length
    : -1
}

/**
 * The count under a field with a limit. It is the only part of the field that runs in the browser.
 * Without script it shows just the limit, and the browser still enforces it. It is not a live
 * region, so a screen reader reads it with the field's description and stays quiet while typing.
 */
export function TextFieldCount({ className, fieldId, id, max }: TextFieldCountProps) {
  const length = useSyncExternalStore(
    (notify) => {
      const field = document.getElementById(fieldId)
      if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) {
        return () => {}
      }
      const form = field.form
      // A reset puts the default text back after its event, so the count is read a moment later.
      const afterReset = () => setTimeout(notify)
      field.addEventListener('input', notify)
      form?.addEventListener('reset', afterReset)
      return () => {
        field.removeEventListener('input', notify)
        form?.removeEventListener('reset', afterReset)
      }
    },
    () => lengthOf(fieldId),
    () => -1,
  )
  return (
    <span className={className} id={id}>
      {length < 0 ? `Max ${max}` : `${length} / ${max}`}
    </span>
  )
}
