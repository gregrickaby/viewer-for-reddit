import type { Metadata } from 'next'
import { Suspense } from 'react'

import { SettingsSection } from '@/components/design/settings/settings-section'
import { SettingsSkeleton } from '@/components/design/settings/settings-skeleton'
import listing from '@/components/feed/listing-feed.module.css'
import { ListingBackLink, ListingTitle } from '@/components/feed/listing-heading'
import { FeedError } from '@/components/islands/feed-error'
import { SettingSwitch } from '@/components/islands/setting-switch'
import { ThemeSetting } from '@/components/islands/theme-setting'
import { PageTransition } from '@/components/motion/transitions'
import { getSettings } from '@/lib/settings'

import styles from './page.module.css'

export const metadata: Metadata = { title: 'Settings' }

async function Controls() {
  const settings = await getSettings()
  return (
    <>
      <SettingsSection title="Content">
        <SettingSwitch
          checked={settings.blurNsfw}
          description="Hides adult images and videos until you choose to show them. Spoilers are always hidden."
          label="Blur NSFW media"
        />
      </SettingsSection>
      <SettingsSection title="Experience">
        <ThemeSetting theme={settings.theme} />
      </SettingsSection>
    </>
  )
}

export default function SettingsPage() {
  return (
    <PageTransition>
      <div className={listing.page}>
        <ListingBackLink href="/home">Home</ListingBackLink>
        <ListingTitle title="Settings" />
        <FeedError title="Couldn't load your settings">
          <div className={styles.sections}>
            <Suspense fallback={<SettingsSkeleton />}>
              <Controls />
            </Suspense>
          </div>
        </FeedError>
      </div>
    </PageTransition>
  )
}
