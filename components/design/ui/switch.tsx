import { useId, type ButtonHTMLAttributes } from 'react'

import styles from './switch.module.css'

interface SwitchProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  | 'aria-checked'
  | 'aria-describedby'
  | 'aria-labelledby'
  | 'children'
  | 'className'
  | 'role'
  | 'type'
> {
  /** The switch can't be pressed. */
  disabled?: boolean
  /** What the switch controls, shown beside it and used as its accessible name. */
  label: string
  /** One line that explains the setting, shown under the label and read after it. */
  description?: string
  /** Whether the setting is on. */
  on: boolean
}

/**
 * A switch for a setting, drawn as a 48x32 track with a sliding knob. The whole row, label
 * included, is the button. It is a submit button with the `switch` role, so inside a `<form>` it
 * saves without JavaScript, and `name` and `value` go with the form. It only displays: the page
 * decides what a press does.
 *
 * @summary an on and off switch with a label, as a submit button
 */
export function Switch({ description, disabled = false, label, on, ...rest }: SwitchProps) {
  const labelId = useId()
  const descriptionId = useId()
  return (
    <button
      aria-checked={on}
      aria-describedby={description ? descriptionId : undefined}
      aria-labelledby={labelId}
      className={styles.row}
      disabled={disabled}
      role="switch"
      type="submit"
      {...rest}
    >
      <span className={styles.text}>
        <span className={styles.label} id={labelId}>
          {label}
        </span>
        {description ? (
          <span className={styles.description} id={descriptionId}>
            {description}
          </span>
        ) : null}
      </span>
      <span aria-hidden="true" className={styles.track}>
        <span className={styles.knob}>
          {on ? (
            <svg className={styles.check} height="12" viewBox="0 0 12 12" width="12">
              <path
                d="M4.21 9.95c-.31 0-.61-.12-.85-.35L.58 6.82a.706.706 0 010-.99c.27-.27.72-.27.99 0l2.64 2.64 6.22-6.22c.27-.27.72-.27.99 0s.27.72 0 .99L5.06 9.6c-.23.23-.54.35-.85.35Z"
                fill="currentColor"
              />
            </svg>
          ) : null}
        </span>
      </span>
    </button>
  )
}
