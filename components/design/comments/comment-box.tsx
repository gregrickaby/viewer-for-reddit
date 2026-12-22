import type { FormEventHandler, KeyboardEventHandler, ReactNode } from 'react'

import { Button } from '@/components/design/ui/button'

import { CancelPress } from './cancel-press'
import styles from './comment-box.module.css'
import { HoldPress } from './hold-press'

/**
 * A form for a new comment, a reply or an edit, with a textarea, a submit button and a reset
 * button. It is a native form, so it works before script loads, and it only displays: the page
 * gives it the action, the field's name and the checks.
 *
 * At rest the box is one 42px pill with no buttons. It opens on focus or once it holds text,
 * done in CSS, and grows with its text where the browser can size a field to its content. Cancel
 * closes it again.
 *
 * @summary a form for a new comment, a reply or an edit
 */
export function CommentBox({
  action,
  busy = false,
  defaultValue,
  disabled = false,
  error,
  fields,
  hint,
  id,
  label,
  maxLength,
  name = 'text',
  onKeyDown,
  onReset,
  onSubmit,
  placeholder = 'Join the conversation',
  submitLabel = 'Comment',
}: {
  /** Where the form goes: a Server Action, or an address that receives the form. */
  action: string | ((formData: FormData) => void | Promise<void>)
  /** The text is on its way: the field can't be changed and the submit button is marked busy. */
  busy?: boolean
  /** The text the box starts with, such as the comment being edited. Cancel puts it back. */
  defaultValue?: string
  /** Disables the textarea and both buttons, for a locked or archived thread. */
  disabled?: boolean
  /** Says what is wrong. It shows under the box and is read out at once. */
  error?: string
  /** Hidden fields the page adds, such as the parent's id. */
  fields?: ReactNode
  /** A note at the start of the button row, such as the save shortcut. Hidden on touch screens. */
  hint?: string
  /** The textarea's id. It must be unique on the page. */
  id: string
  /** The textarea's accessible name, shown to screen readers only. */
  label: string
  /** The most characters the field takes. */
  maxLength?: number
  /** The field's name in the form. */
  name?: string
  /** The field's key handler, for a shortcut that submits. */
  onKeyDown?: KeyboardEventHandler<HTMLTextAreaElement>
  /** Runs when Cancel is pressed. Calling `preventDefault()` keeps the text. */
  onReset?: FormEventHandler<HTMLFormElement>
  /** The form's submit handler, for a client island that runs the action itself. */
  onSubmit?: FormEventHandler<HTMLFormElement>
  /** Shown while the field is empty. */
  placeholder?: string
  /** The submit button's label. */
  submitLabel?: string
}) {
  const errorId = error ? `${id}-error` : undefined
  const hintId = hint ? `${id}-hint` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  return (
    <form
      action={action}
      className={styles.form}
      onReset={onReset}
      onSubmit={onSubmit}
      tabIndex={-1}
    >
      {fields}
      <HoldPress />
      <CancelPress />
      <label className="visually-hidden" htmlFor={id}>
        {label}
      </label>
      <div className={styles.box}>
        <textarea
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          className={styles.text}
          defaultValue={defaultValue}
          disabled={disabled}
          id={id}
          maxLength={maxLength}
          name={name}
          onKeyDown={onKeyDown}
          placeholder={placeholder || ' '}
          readOnly={busy}
          required
        />
        <div className={styles.footer}>
          {hint ? (
            <span className={styles.hint} id={hintId}>
              {hint}
            </span>
          ) : null}
          <Button disabled={disabled} size="sm" type="reset" variant="secondary">
            Cancel
          </Button>
          <Button
            aria-busy={busy || undefined}
            aria-disabled={busy || undefined}
            disabled={disabled}
            size="sm"
            type="submit"
            variant="primary"
          >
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
