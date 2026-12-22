import { Icon } from '@/components/design/ui/icon'

import styles from './nsfw-mark.module.css'

/**
 * The NSFW icon and word after a row's name or in a hover card.
 *
 * @summary the NSFW mark of a result row or hover card
 */
export function NsfwMark() {
  return (
    <span className={`${styles.mark} ${styles.nsfw}`}>
      <Icon name="nsfw" size={12} />
      <span>NSFW</span>
    </span>
  )
}
