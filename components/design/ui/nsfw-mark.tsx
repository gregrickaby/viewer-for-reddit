import { Icon } from '@/components/design/ui/icon'

import styles from './nsfw-mark.module.css'

/**
 * The NSFW icon and word after a row's name, as the search suggestions draw them.
 *
 * @summary the NSFW mark of a result row
 */
export function NsfwMark() {
  return (
    <span className={`${styles.mark} ${styles.nsfw}`}>
      <Icon name="nsfw" size={12} />
      <span>NSFW</span>
    </span>
  )
}
