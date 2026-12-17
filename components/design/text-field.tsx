import {
  useId,
  type CSSProperties,
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'

import { TextFieldCount } from './text-field-count'
import styles from './text-field.module.css'

type Name = { label: string; 'aria-label'?: never } | { label?: undefined; 'aria-label': string }

interface Shared {
  /** Help shown under the field and read after its name. An error takes its place. */
  hint?: string
  /** Says what is wrong. The field gets a red ring, an icon goes with the message, and the field is marked invalid. */
  error?: string
}

type Owned =
  | 'aria-describedby'
  | 'aria-invalid'
  | 'aria-label'
  | 'children'
  | 'className'
  | 'id'
  | 'style'

type SingleLine = Shared &
  Name &
  Omit<InputHTMLAttributes<HTMLInputElement>, Owned> & {
    /** One line. The default. */
    multiline?: false
    rows?: never
  }

type MultiLine = Shared &
  Name &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, Owned> & {
    /**
     * Several lines: a textarea that grows with its text up to 10 lines, then scrolls. A browser
     * without `field-sizing` keeps the field at its rows and scrolls, and its handle drags it taller
     * up to 10 lines.
     */
    multiline: true
    /** The lines it shows when empty. */
    rows?: number
  }

export type TextFieldProps = SingleLine | MultiLine

const ERROR_ICON =
  'M11.21 13.5a1.21 1.21 0 11-2.42 0 1.21 1.21 0 012.42 0ZM19 10c0-4.963-4.038-9-9-9s-9 4.037-9 9 4.038 9 9 9 9-4.037 9-9Zm-1.801 0c0 3.97-3.229 7.2-7.199 7.2-3.97 0-7.199-3.23-7.199-7.2S6.03 2.8 10 2.8c3.97 0 7.199 3.23 7.199 7.2Zm-6.441 1.24.242-6H9l.242 6h1.516Z'

/**
 * A filled text field. With a visible label it is 56px tall and the label sits inside, floating up
 * once there is text or focus, done in CSS so it works before script runs, with a default value and
 * with autofill. With no visible label it is 40px tall and needs an `aria-label`. It renders a
 * native input or textarea, so it works in a plain form, and it only displays: the page owns the
 * value and the checks. With `maxLength` a small client part counts the characters; without
 * script it shows just the limit.
 *
 * @summary a filled text field with a floating label, hint, error and character count
 */
export function TextField(props: TextFieldProps) {
  const { error, hint, label, multiline, ...native } = props
  const id = useId()
  const hintId = useId()
  const errorId = useId()
  const countId = useId()
  const maxLength = native.maxLength
  const describedBy =
    [error ? errorId : hint ? hintId : null, maxLength ? countId : null]
      .filter(Boolean)
      .join(' ') || undefined
  const shared = {
    'aria-describedby': describedBy,
    'aria-invalid': error ? true : undefined,
    className: styles.control,
    id,
    placeholder: label ? ' ' : undefined,
  }
  const field = [
    styles.field,
    label ? styles.labelled : styles.compact,
    multiline ? styles.multiline : '',
    error ? styles.invalid : '',
    native.disabled ? styles.disabled : '',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <div className={styles.root}>
      <div
        className={field}
        style={multiline ? ({ '--rows': native.rows ?? 3 } as CSSProperties) : undefined}
      >
        {multiline ? (
          <textarea {...shared} {...(native as TextareaHTMLAttributes<HTMLTextAreaElement>)} />
        ) : (
          <input {...shared} {...(native as InputHTMLAttributes<HTMLInputElement>)} />
        )}
        {label ? (
          <label className={styles.label} htmlFor={id}>
            {label}
            {native.required ? (
              <span aria-hidden="true" className={styles.required}>
                {' *'}
              </span>
            ) : null}
          </label>
        ) : null}
      </div>
      {error || hint || maxLength ? (
        <div className={styles.footer}>
          {error ? (
            <p className={`${styles.message} ${styles.error}`} id={errorId}>
              <svg aria-hidden="true" height="16" viewBox="0 0 20 20" width="16">
                <path d={ERROR_ICON} fill="currentColor" />
              </svg>
              {error}
            </p>
          ) : hint ? (
            <p className={styles.message} id={hintId}>
              {hint}
            </p>
          ) : null}
          {maxLength ? (
            <TextFieldCount
              className={styles.count}
              fieldId={id}
              id={countId}
              max={maxLength}
              value={native.value}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
