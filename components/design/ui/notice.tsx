import type { ReactNode } from 'react'

import styles from './notice.module.css'

/**
 * The gray box the locked and removed notices share: a 56px hairline box with gray text, and
 * room for an icon before the text.
 *
 * @summary the gray notice box
 */
export function Notice({
  children,
}: {
  /** The message. */
  children: ReactNode
}) {
  return <p className={styles.notice}>{children}</p>
}
