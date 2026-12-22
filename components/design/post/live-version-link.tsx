import { ButtonLink } from '@/components/design/ui/button'

import styles from './live-version-link.module.css'

/**
 * The way to a post that only runs on Reddit, such as an interactive game thread: a gray link
 * above the post's text that opens the live post on reddit.com in a new tab.
 *
 * @summary a link to the live version of a post on Reddit
 */
export function LiveVersionLink({
  href,
}: {
  /** The post's address on reddit.com. */
  href: string
}) {
  return (
    <p className={styles.live}>
      <ButtonLink href={href} rel="noopener noreferrer" target="_blank" variant="secondary">
        View live version on Reddit
      </ButtonLink>
    </p>
  )
}
