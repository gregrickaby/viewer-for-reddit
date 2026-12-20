import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from 'react'

import styles from './button.module.css'

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
  /**
   * Black (near-white in dark) for the one main action on a screen and for Join in a post's
   * header, gray for everything else. Use `outlined` for a state that is already on, such as
   * Joined, and for the quiet actions that sit beside a filled button in a community's header.
   * Everywhere else the quiet button is `secondary`.
   */
  variant?: 'primary' | 'secondary' | 'outlined'
  /**
   * `xs` is the 24px button for a post's header, such as Join. `sm` is 32px with 12px type, for
   * a retry inside a message. `lg` is 48px with 14px type, for a retry under a feed.
   */
  size?: 'default' | 'xs' | 'sm' | 'lg'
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
      className={`${styles.button} ${styles[variant]}${size === 'default' ? '' : ` ${styles[size]}`}`}
      type={type}
      {...rest}
    >
      {children}
    </button>
  )
}

interface ButtonLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'className'> {
  /** Where the link goes. A plain link, so the browser makes a full page load. */
  href: string
  /** The same two looks as `Button`. */
  variant?: 'primary' | 'secondary'
}

/**
 * A link that looks like `Button`, for an action that leaves the page, such as signing in again.
 * It is an `a`, so it keeps the address as given, query string included.
 *
 * @summary a link drawn as a pill button
 */
export function ButtonLink({ children, variant = 'primary', ...rest }: ButtonLinkProps) {
  return (
    <a className={`${styles.button} ${styles[variant]} ${styles.link}`} {...rest}>
      {children}
    </a>
  )
}
