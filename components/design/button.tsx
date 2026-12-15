import type { ButtonHTMLAttributes } from 'react'

import styles from './button.module.css'

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
  /**
   * Black (near-white in dark) for the one main action on a screen and for Join in a post's
   * header, gray for everything else.
   */
  variant?: 'primary' | 'secondary'
  /** `xs` is the 24px button for a post's header, such as Join. */
  size?: 'default' | 'xs'
}

/**
 * A pill button for actions that don't navigate. Use `primary` once per screen and
 * `secondary` for the rest. The one exception is Join (`size="xs"`) in a post's header, which is
 * `primary` on every post that shows it.
 *
 * @summary a pill button, black for the main action and gray for the rest
 */
export function Button({
  children,
  size = 'default',
  type = 'button',
  variant = 'primary',
  ...rest
}: ButtonProps) {
  return (
    <button
      className={`${styles.button} ${styles[variant]}${size === 'xs' ? ` ${styles.xs}` : ''}`}
      type={type}
      {...rest}
    >
      {children}
    </button>
  )
}
