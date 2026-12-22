import type { Route } from 'next'
import Link from 'next/link'
import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from 'react'

import styles from './button.module.css'

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
  /** What a press does in a form. It is `button` unless set, so a press submits nothing. */
  type?: ButtonHTMLAttributes<HTMLButtonElement>['type']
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
  /**
   * Where the link goes. An address inside the app (not under `/api/`) is a `next/link`, so it
   * navigates without a full page load; anything else is a plain `a`.
   */
  href: string
  /** The same two looks as `Button`. */
  variant?: 'primary' | 'secondary'
  /** `lg` is the 48px button, for the main actions of a signed-out page. */
  size?: 'default' | 'lg'
  /** View transition types for an in-app link, such as `['nav-back']`. Ignored for other addresses. */
  transitionTypes?: string[]
}

/** In the app and meant for the router: a path, not a protocol-relative or outside address, and not a route handler. */
function isAppPage(href: string): boolean {
  return href.startsWith('/') && !href.startsWith('//') && !href.startsWith('/api/')
}

/**
 * A link that looks like `Button`, for an action that goes somewhere, such as Home or signing in
 * again. In-app pages navigate through the router; route handlers and outside addresses stay a
 * plain `a`, which keeps the address as given, query string included.
 *
 * @summary a link drawn as a pill button
 */
export function ButtonLink({
  children,
  href,
  size = 'default',
  transitionTypes,
  variant = 'primary',
  ...rest
}: ButtonLinkProps) {
  const className = `${styles.button} ${styles[variant]} ${styles.link}${size === 'lg' ? ` ${styles.lg}` : ''}`
  if (isAppPage(href)) {
    return (
      <Link className={className} href={href as Route} transitionTypes={transitionTypes} {...rest}>
        {children}
      </Link>
    )
  }
  return (
    <a className={className} href={href} {...rest}>
      {children}
    </a>
  )
}
