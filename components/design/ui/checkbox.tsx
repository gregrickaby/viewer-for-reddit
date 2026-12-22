import { useId, type ButtonHTMLAttributes } from 'react'

import styles from './checkbox.module.css'

interface CheckboxProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  | 'aria-checked'
  | 'aria-describedby'
  | 'aria-invalid'
  | 'aria-labelledby'
  | 'children'
  | 'className'
  | 'role'
  | 'type'
> {
  /** The box can't be pressed. */
  disabled?: boolean
  /** What the box is for, shown beside it and used as its accessible name. */
  label: string
  /** Whether the box is ticked. */
  checked: boolean
  /** Says what is wrong. The box and the message turn red, and the message is read after the name. */
  error?: string
}

const EMPTY =
  'M14.7 18H5.3C3.48 18 2 16.52 2 14.7V5.3C2 3.48 3.48 2 5.3 2h9.4C16.52 2 18 3.48 18 5.3v9.4c0 1.82-1.48 3.3-3.3 3.3ZM5.3 3.8c-.83 0-1.5.67-1.5 1.5v9.4c0 .83.67 1.5 1.5 1.5h9.4c.83 0 1.5-.67 1.5-1.5V5.3c0-.83-.67-1.5-1.5-1.5H5.3Z'
const TICKED =
  'M14.698 2h-9.4a3.304 3.304 0 00-3.3 3.3v9.4c0 1.82 1.48 3.301 3.3 3.301h9.4c1.82 0 3.3-1.48 3.3-3.301V5.3c0-1.819-1.48-3.3-3.3-3.3ZM9.177 13.236a.899.899 0 01-1.274 0l-2.545-2.545 1.275-1.275 1.908 1.909L13.365 6.5l1.275 1.275-5.462 5.462-.001-.001Z'

/**
 * A tick box with a label: a 16px box in a 44px row, and the whole row is the button. It is a
 * submit button with the `checkbox` role, so inside a `<form>` it saves without JavaScript, and
 * `name` and `value` go with the form. It only displays: the page decides what a press does.
 * There is no mixed state.
 *
 * @summary a tick box with a label, as a submit button
 */
export function Checkbox({ checked, disabled = false, error, label, ...rest }: CheckboxProps) {
  const labelId = useId()
  const errorId = useId()
  return (
    <div className={styles.root}>
      <button
        aria-checked={checked}
        aria-describedby={error ? errorId : undefined}
        aria-invalid={error ? true : undefined}
        aria-labelledby={labelId}
        className={`${styles.row}${error ? ` ${styles.invalid}` : ''}`}
        disabled={disabled}
        role="checkbox"
        type="submit"
        {...rest}
      >
        <svg aria-hidden="true" className={styles.box} height="16" viewBox="0 0 20 20" width="16">
          <path d={checked ? TICKED : EMPTY} fill="currentColor" />
        </svg>
        <span className={styles.label} id={labelId}>
          {label}
        </span>
      </button>
      {error ? (
        <p className={styles.error} id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  )
}
