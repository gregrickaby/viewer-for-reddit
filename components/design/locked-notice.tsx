import { Icon } from '@/components/design/icon'

import styles from './locked-notice.module.css'

/**
 * The notice under a locked post: an outline lock and "Locked post. New comments cannot be
 * posted." It belongs on the post page, so the feed's post card doesn't draw it.
 *
 * @summary the locked post notice
 */
export function LockedNotice() {
  return (
    <p className={styles.notice}>
      <Icon name="lock" size={24} />
      Locked post. New comments cannot be posted.
    </p>
  )
}
