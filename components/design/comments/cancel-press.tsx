'use client'

/** Takes focus out of a box whose Cancel was just pressed, which would otherwise hold it open. */
function leave(form: HTMLFormElement) {
  const active = document.activeElement
  if (!(active instanceof HTMLElement) || !form.contains(active)) return
  // The keyboard rests on the button when it presses it; a mouse or a tap leaves focus in the field.
  const keyboard = active.matches('button:focus-visible')
  const details = form
    .closest('[data-reply-box]')
    ?.parentElement?.querySelector<HTMLDetailsElement>('details[data-reply]')
  if (!keyboard) active.blur()
  else if (details) details.querySelector('summary')?.focus()
  else form.focus()
  if (details) details.open = false
}

/**
 * Put inside a form that stays open while focus is in it. Its reset button then closes it, and
 * a comment's reply box closes its Reply with it. A reset from script, or one the form's
 * `onReset` refuses, moves nothing.
 *
 * @summary closes a form when its Cancel button is pressed
 */
export function CancelPress() {
  return (
    <span
      hidden
      ref={(marker) => {
        const form = marker?.closest('form')
        if (!form) return
        const isCancel = (event: Event) =>
          (event.target as Element).closest('button[type="reset"]') !== null
        // Safari doesn't focus a pressed button, so the field would blur and take the button
        // away before the click lands.
        const hold = (event: MouseEvent) => {
          if (isCancel(event)) event.preventDefault()
        }
        const reset = (event: Event) =>
          void setTimeout(() => {
            if (!event.defaultPrevented) leave(form)
          })
        const click = (event: MouseEvent) => {
          if (isCancel(event)) form.addEventListener('reset', reset, { once: true })
        }
        form.addEventListener('mousedown', hold)
        form.addEventListener('click', click)
        return () => {
          form.removeEventListener('mousedown', hold)
          form.removeEventListener('click', click)
          form.removeEventListener('reset', reset)
        }
      }}
    />
  )
}
