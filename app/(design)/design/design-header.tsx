import Link from 'next/link'
import { Suspense } from 'react'

import { signOut } from '@/app/actions/auth'
import { AccountMenu } from '@/components/design/account-menu'
import { MenuItem } from '@/components/design/menu'
import { QuickSettingsMenu } from '@/components/design/quick-settings-menu'
import { SidebarButton } from '@/components/design/sidebar'
import { SiteHeader } from '@/components/design/site-header'
import { DesignSearch } from '@/components/islands/design-search'
import { SettingSwitch } from '@/components/islands/setting-switch'
import { ThemeToggle } from '@/components/islands/theme-toggle'
import { getUsername } from '@/lib/auth/session'
import { getSettings } from '@/lib/settings'
import { SITE } from '@/lib/site'

import { getDesignAvatar } from './design-me'
import styles from './design.module.css'

/**
 * The redesign's header. The name and the search box show at once; the gear reads the settings
 * cookies and the account button reads the session, so each streams in behind a placeholder of
 * its own size.
 */
export function DesignHeader() {
  return (
    <SiteHeader
      account={
        <Suspense fallback={<span aria-hidden="true" className={styles.accountHolder} />}>
          <DesignAccount />
        </Suspense>
      }
      brand={<Link href="/">{SITE.name}</Link>}
      menu={<SidebarButton id="design-sidebar" />}
      search={<DesignSearch />}
      settings={
        <Suspense fallback={<span aria-hidden="true" className={styles.settingsHolder} />}>
          <DesignSettings />
        </Suspense>
      }
    />
  )
}

/** Dark mode and Blur NSFW media: the controls the live app's gear uses. */
async function DesignSettings() {
  const settings = await getSettings()
  return (
    <QuickSettingsMenu id="design-settings">
      <ThemeToggle theme={settings.theme} />
      <SettingSwitch
        checked={settings.blurNsfw}
        description="Hides adult images and videos until you choose to show them"
        label="Blur NSFW media"
      />
    </QuickSettingsMenu>
  )
}

/** The signed-in person's menu, as the live header reads it: the session, then `getMe()`. */
async function DesignAccount() {
  const username = await getUsername()
  if (!username) return null
  const icon = await getDesignAvatar()
  return (
    <AccountMenu
      avatarSrc={icon}
      id="design-account"
      name={username}
      profileHref={`/user/${username}`}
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
