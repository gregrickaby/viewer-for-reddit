import type { Metadata } from 'next'
import { Suspense } from 'react'

import { LayoutPicker } from '@/components/islands/layout-picker'
import { SettingSwitch } from '@/components/islands/setting-switch'
import { ThemeToggle } from '@/components/islands/theme-toggle'
import { PageTransition } from '@/components/motion/transitions'
import { BackLink } from '@/components/ui/back-link'
import { getSettings } from '@/lib/settings'

import styles from './page.module.css'

export const metadata: Metadata = { title: 'Settings' }

async function Controls() {
  const settings = await getSettings()
  return (
    <div className={styles.card}>
      <ThemeToggle theme={settings.theme} />
      <LayoutPicker layout={settings.layout} />
      <SettingSwitch
        checked={settings.blurNsfw}
        description="Hides adult images and videos until you choose to show them. Spoilers are always hidden."
        label="Blur NSFW media"
      />
    </div>
  )
}

export default function SettingsPage() {
  return (
    <PageTransition>
      <div className={styles.page}>
        <BackLink href="/home">Home</BackLink>
        <h1 className={styles.title}>Settings</h1>
        <Suspense fallback={<span aria-busy="true" className={`skeleton ${styles.skeleton}`} />}>
          <Controls />
        </Suspense>
      </div>
    </PageTransition>
  )
}
