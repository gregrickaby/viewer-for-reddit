import { Icon } from '@/components/design/ui/icon'
import { Notice } from '@/components/design/ui/notice'

/**
 * The notice under a locked post: an outline lock and "Locked post. New comments cannot be
 * posted." It belongs on the post page, so the feed's post card doesn't draw it.
 *
 * @summary the locked post notice
 */
export function LockedNotice() {
  return (
    <Notice>
      <Icon name="lock" size={24} />
      Locked post. New comments cannot be posted.
    </Notice>
  )
}
