import type { Route } from 'next'
import Link from 'next/link'
import type { MouseEventHandler } from 'react'

import { Icon } from '@/components/design/ui/icon'

import styles from './back-link.module.css'

/**
 * A round gray back button with a left arrow and no visible text. The link's name says where it
 * goes, such as `Back to r/pics`.
 *
 * @summary a round gray back button that names its destination
 */
export function BackLink({
  href,
  interestfor,
  label,
  onClick,
}: {
  /** The page to go back to. */
  href: string
  /** The id of a hover card popover to show while the link has interest. */
  interestfor?: string
  /** Where the link goes, such as `r/pics` or `Home`, used in the accessible name. */
  label: string
  /** Runs before the navigation, such as to go back in history instead. */
  onClick?: MouseEventHandler<HTMLAnchorElement>
}) {
  return (
    <Link
      aria-label={`Back to ${label}`}
      className={styles.link}
      href={href as Route}
      interestfor={interestfor}
      onClick={onClick}
      transitionTypes={['nav-back']}
    >
      <Icon name="back" size={16} />
    </Link>
  )
}
