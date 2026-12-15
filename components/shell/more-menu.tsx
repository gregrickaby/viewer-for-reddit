import { getUsername } from '@/lib/auth/session'
import { getSettings } from '@/lib/settings'

import { MORE_MENU_ID } from './more-button'
import styles from './more-menu.module.css'
import { SettingsRows } from './settings-menu'
import { AccountNav, SignOutForm } from './user-menu'

/**
 * The "•••" on phones: the gear's and the avatar's menus in one native popover,
 * so the bar keeps room for the feed switcher. It lives outside the header, so
 * the post page's nav bar can open it while the header is hidden.
 */
export async function MoreMenu() {
  const [settings, username] = await Promise.all([getSettings(), getUsername()])
  return (
    <div className={styles.menu} id={MORE_MENU_ID} popover="auto">
      {username ? (
        <>
          <p className={styles.who}>{`u/${username}`}</p>
          <AccountNav username={username} />
        </>
      ) : null}
      <div className={styles.settings}>
        <SettingsRows settings={settings} />
      </div>
      {username ? <SignOutForm /> : null}
    </div>
  )
}
