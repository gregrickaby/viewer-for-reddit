import preview from '@/.storybook/preview'
import styles from '@/app/(app)/settings/page.module.css'
import { SettingsSection } from '@/components/design/settings/settings-section'
import { SettingsSkeleton } from '@/components/design/settings/settings-skeleton'
import { ThemeChoice } from '@/components/design/settings/theme-choice'
import { AppFrame, expectPage } from '@/components/design/story/page-frame'
import { Switch } from '@/components/design/ui/switch'
import listing from '@/components/feed/listing-feed.module.css'
import { ListingBackLink, ListingTitle } from '@/components/feed/listing-heading'

function Screen({ loading = false }: { loading?: boolean }) {
  return (
    <AppFrame current={null}>
      <div className={listing.page}>
        <ListingBackLink href="/home">Home</ListingBackLink>
        <ListingTitle title="Settings" />
        <div className={styles.sections}>
          {loading ? (
            <SettingsSkeleton />
          ) : (
            <>
              <SettingsSection title="Content">
                <Switch
                  description="Hides adult images and videos until you choose to show them. Spoilers are always hidden."
                  label="Blur NSFW media"
                  on
                />
              </SettingsSection>
              <SettingsSection title="Experience">
                <ThemeChoice name="theme" value="system" />
              </SettingsSection>
            </>
          )}
        </div>
      </div>
    </AppFrame>
  )
}

const meta = preview.meta({
  title: 'Pages/Settings',
  component: Screen,
  parameters: { layout: 'fullscreen' },
})

export const Default = meta.story({
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const Loading = meta.story({
  args: { loading: true },
  play: ({ canvasElement }) => expectPage(canvasElement),
})
