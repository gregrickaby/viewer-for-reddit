import Link from 'next/link'
import { Suspense } from 'react'

import { signOut } from '@/app/actions/auth'
import { Wordmark } from '@/components/brand/wordmark'
import { SearchBox } from '@/components/design/search/search-box'
import { AccountMenu } from '@/components/design/shell/account-menu'
import { CreateLink } from '@/components/design/shell/create-link'
import { QuickSettingsMenu } from '@/components/design/shell/quick-settings-menu'
import { SidebarButton } from '@/components/design/shell/sidebar'
import { SiteHeader } from '@/components/design/shell/site-header'
import { MenuItem } from '@/components/design/ui/menu'
import { CreatePostLink } from '@/components/islands/create-post-link'
import { RefreshRow } from '@/components/islands/refresh-row'
import { SettingSwitch } from '@/components/islands/setting-switch'
import { SiteSearch } from '@/components/islands/site-search'
import { ThemeSetting } from '@/components/islands/theme-setting'
import { getUsername } from '@/lib/auth/session'
import { getSettings } from '@/lib/settings'

import styles from './app-header.module.css'
import { SIDEBAR_ID } from './app-sidebar'
import { getMyAvatar } from './my-avatar'

/**
 * The bar at the top of every signed-in page. The name and the search box show at once; the gear
 * reads the settings cookies and the account button reads the session, so each streams in behind
 * a placeholder of its own size. The search box reads the page's address, so it sits behind a
 * boundary too, with the plain box until then.
 */
export function AppHeader({
  brandHref = '/home',
  sidebarId = SIDEBAR_ID,
}: {
  /** Where the name goes. */
  brandHref?: '/' | '/home'
  /** The id of the sidebar the Menu button opens. */
  sidebarId?: string
}) {
  return (
    <SiteHeader
      account={
        <Suspense fallback={<span aria-hidden="true" className={styles.accountHolder} />}>
          <Account />
        </Suspense>
      }
      brand={
        <Link href={brandHref}>
          <Wordmark />
        </Link>
      }
      create={
        <Suspense fallback={<CreateLink href="/submit" />}>
          <CreatePostLink />
        </Suspense>
      }
      menu={<SidebarButton id={sidebarId} />}
      search={
        <Suspense fallback={<SearchBox action="/search" />}>
          <Search />
        </Suspense>
      }
      settings={
        <Suspense fallback={<span aria-hidden="true" className={styles.settingsHolder} />}>
          <Settings />
        </Suspense>
      }
    />
  )
}

/** The search box, which blurs NSFW pictures in its suggestions under the blur setting. */
async function Search() {
  const { blurNsfw } = await getSettings()
  return <SiteSearch blurNsfw={blurNsfw} />
}

/** The display mode and Blur NSFW media. */
async function Settings() {
  const settings = await getSettings()
  return (
    <QuickSettingsMenu id="app-settings">
      <ThemeSetting theme={settings.theme} />
      <SettingSwitch
        checked={settings.blurNsfw}
        description="Hides adult images and videos until you choose to show them"
        label="Blur NSFW media"
      />
    </QuickSettingsMenu>
  )
}

/** The signed-in person's menu: the session, then `getMe()` for the picture. */
async function Account() {
  const username = await getUsername()
  if (!username) return null
  const icon = await getMyAvatar()
  return (
    <AccountMenu
      avatarSrc={icon}
      id="app-account"
      name={username}
      profileHref={`/user/${username}`}
      refresh={<RefreshRow menuId="app-account" />}
      savedHref="/saved"
      settingsHref="/settings"
      signOut={
        <MenuItem action={signOut} icon="logout">
          Sign out
        </MenuItem>
      }
      subscriptionsHref="/subreddits"
    />
  )
}
