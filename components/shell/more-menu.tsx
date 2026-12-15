import { getUsername } from '@/lib/auth/session'
import { getSettings } from '@/lib/settings'

import styles from './more-menu.module.css'
import { SettingsRows } from './settings-menu'
import { AccountNav, SignOutForm } from './user-menu'

export const MORE_MENU_ID = 'more-menu'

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

export function MoreButton({ className }: { className?: string }) {
  return (
    <button
      aria-label="More"
      className={`${styles.trigger} ${className ?? ''}`.trim()}
      popoverTarget={MORE_MENU_ID}
      type="button"
    >
      <svg aria-hidden="true" focusable="false" height="22" viewBox="0 0 24 24" width="22">
        <circle cx="5" cy="12" r="1.8" />
        <circle cx="12" cy="12" r="1.8" />
        <circle cx="19" cy="12" r="1.8" />
      </svg>
    </button>
  )
}
