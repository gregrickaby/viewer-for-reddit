import type { InputHTMLAttributes, ReactNode } from 'react'

import styles from './choice.module.css'

interface ChoiceProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'children' | 'className' | 'type'
> {
  /** The option's name, as the reader sees it. It wraps when long. */
  label: ReactNode
}

/**
 * One option of a group where exactly one can be picked: a 44px row with the browser's own 20px
 * radio, tinted with the accent color, and the label. The whole row is the target. Give every
 * option of a group the same `name`, and put the group in a `<fieldset>` with a `<legend>`.
 * It is a native radio, so it works in a form without script and the arrow keys move between
 * the options.
 *
 * @summary one radio option in a 44px row
 */
export function Choice({ label, ...rest }: ChoiceProps) {
  return (
    <label className={styles.option}>
      <input className={styles.radio} type="radio" {...rest} />
      <span className={styles.label}>{label}</span>
    </label>
  )
}
