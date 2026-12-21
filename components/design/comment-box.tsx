import type { FormEventHandler, ReactNode } from 'react'

import { Button } from './button'
import styles from './comment-box.module.css'

/**
 * A form for a top-level comment, with a textarea, a submit button and a reset button. It is a
 * native form, so it works before script loads, and it only displays: the page gives it the
 * action, the field's name and the checks.
 *
 * At rest the box is one 42px pill with no buttons. It opens on focus or once it holds text,
 * done in CSS, and grows with its text where the browser can size a field to its content.
 *
 * @summary a form for a top-level comment
 */
export function CommentBox({
  action,
  disabled = false,
  error,
  fields,
  id,
  label,
  maxLength,
  name = 'text',
  onSubmit,
  placeholder = 'Join the conversation',
  submitLabel = 'Comment',
}: {
  /** Where the form goes: a Server Action, or an address that receives the form. */
  action: string | ((formData: FormData) => void | Promise<void>)
  /** Disables the textarea and both buttons, for a locked or archived thread. */
  disabled?: boolean
  /** Says what is wrong. It shows under the box and is read out at once. */
  error?: string
  /** Hidden fields the page adds, such as the parent's id. */
  fields?: ReactNode
  /** The textarea's id. It must be unique on the page. */
  id: string
  /** The textarea's accessible name, shown to screen readers only. */
  label: string
  /** The most characters the field takes. */
  maxLength?: number
  /** The field's name in the form. */
  name?: string
  /** The form's submit handler, for a client island that runs the action itself. */
  onSubmit?: FormEventHandler<HTMLFormElement>
  /** Shown while the field is empty. */
  placeholder?: string
  /** The submit button's label. */
  submitLabel?: string
}) {
  const errorId = error ? `${id}-error` : undefined
  return (
    <form action={action} className={styles.form} onSubmit={onSubmit}>
      {fields}
      <label className="visually-hidden" htmlFor={id}>
        {label}
      </label>
      <div className={styles.box}>
        <textarea
          aria-describedby={errorId}
          aria-invalid={error ? true : undefined}
          className={styles.text}
          disabled={disabled}
          id={id}
          maxLength={maxLength}
          name={name}
          placeholder={placeholder || ' '}
        />
        <div className={styles.footer}>
          <Button disabled={disabled} size="sm" type="reset" variant="secondary">
            Cancel
          </Button>
          <Button disabled={disabled} size="sm" type="submit" variant="primary">
            {submitLabel}
          </Button>
        </div>
      </div>
      {error ? (
        <p className={styles.error} id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </form>
  )
}
