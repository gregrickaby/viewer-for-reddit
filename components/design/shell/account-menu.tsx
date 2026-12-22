import type { ReactNode } from 'react'

import { Avatar } from '@/components/design/people/avatar'
import { MenuDivider, MenuItem, MenuList } from '@/components/design/ui/menu'
import { MenuPanel } from '@/components/design/ui/menu-panel'

import styles from './account-menu.module.css'

interface AccountMenuProps {
  /**
   * The panel's id, which the avatar button points at. It must be unique on the whole page, such
   * as `account-menu`.
   */
  id: string
  /** The signed-in username, without `u/`. It is the second line of the profile row. */
  name: string
  /** The user's picture. Without one, the avatar shows a person icon. */
  avatarSrc?: string | null
  /** Where View profile goes. */
  profileHref: string
  /** Where Saved goes. */
  savedHref: string
  /** Where Subscriptions goes. */
  subscriptionsHref: string
  /** Where Settings goes. */
  settingsHref: string
  /**
   * The Sign out row, a `MenuItem` with `icon="logout"` and an `action`, so it posts a form
   * without script. It is a slot, because the sign out action is the page's.
   */
  signOut: ReactNode
  /** A Refresh row, a `MenuItem` with `icon="replay"`, for a page that has something to read again. */
  refresh?: ReactNode
}

/**
 * The signed-in user's avatar as a button that opens a panel: View profile with the user's name
 * under it, Saved, Subscriptions, Refresh where the page has
 * something to read again, and Sign out, then a line and Settings. It works with no script,
 * on the browser's popover support, which closes the panel on Escape and on a tap outside it
 * and puts focus back on the button. Under 768px the panel is a sheet at the bottom of the
 * screen with a grab handle and no title; from 768px it is a small menu under the button, at
 * least 256px wide.
 *
 * It is a labelled dialog holding links and a form button, not an ARIA menu, so Tab moves
 * between the rows. It renders the trigger and then the panel, side by side, so the parent
 * places both.
 *
 * @summary an avatar button that opens the account menu
 */
export function AccountMenu({
  avatarSrc,
  id,
  name,
  profileHref,
  refresh,
  savedHref,
  settingsHref,
  signOut,
  subscriptionsHref,
}: AccountMenuProps) {
  return (
    <>
      <button
        aria-label="Open account menu"
        className={styles.trigger}
        popoverTarget={id}
        type="button"
      >
        <Avatar size={32} src={avatarSrc} />
      </button>
      <MenuPanel handle id={id} label="Account" placement="anchored">
        <div className={styles.body}>
          <MenuList>
            <MenuItem
              description={`u/${name}`}
              href={profileHref}
              media={<Avatar size={32} src={avatarSrc} />}
            >
              View profile
            </MenuItem>
            <MenuItem href={savedHref} icon="saved">
              Saved
            </MenuItem>
            <MenuItem href={subscriptionsHref} icon="communities">
              Subscriptions
            </MenuItem>
            {refresh}
            {signOut}
            <MenuDivider />
            <MenuItem href={settingsHref} icon="settings">
              Settings
            </MenuItem>
          </MenuList>
        </div>
      </MenuPanel>
    </>
  )
}
