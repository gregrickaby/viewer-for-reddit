import preview from '@/.storybook/preview'
import multis from '@/app/(app)/multis/multis.module.css'
import { SettingsSection } from '@/components/design/settings/settings-section'
import { AppFrame, expectPage } from '@/components/design/story/page-frame'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { Button, ButtonLink } from '@/components/design/ui/button'
import { EmptyState } from '@/components/design/ui/empty-state'
import { ListRow, ListRows } from '@/components/design/ui/list-row'
import { TextField } from '@/components/design/ui/text-field'
import listing from '@/components/feed/listing-feed.module.css'
import { ListingBackLink, ListingTitle } from '@/components/feed/listing-heading'

function Screen({ empty = false }: { empty?: boolean }) {
  return (
    <AppFrame current={null}>
      <div className={`${listing.page} ${multis.headings}`}>
        <ListingBackLink href="/home">Home</ListingBackLink>
        <ListingTitle title="Custom feeds" />
        {empty ? (
          <EmptyState title="No custom feeds yet">
            A custom feed combines several communities into one feed. Create one below.
          </EmptyState>
        ) : (
          <ListRows>
            {['Cozy corners', 'Weekend projects'].map((name, index) => (
              <ListRow
                actions={
                  <ButtonLink href={`/multis/${index}`} variant="secondary">
                    Edit
                  </ButtonLink>
                }
                details="3 communities · Private"
                href={`/m/${index}`}
                key={name}
                name={name}
                src={sampleAvatar(index + 1)}
              />
            ))}
          </ListRows>
        )}
        <SettingsSection title="New custom feed">
          <form className={multis.form}>
            <TextField label="Name" maxLength={50} name="displayName" required />
            <TextField
              label="Description (optional)"
              maxLength={500}
              multiline
              name="description"
              rows={2}
            />
            <div>
              <Button type="button" variant="primary">
                Create
              </Button>
            </div>
          </form>
        </SettingsSection>
      </div>
    </AppFrame>
  )
}

const meta = preview.meta({
  title: 'Pages/Multireddits/List',
  component: Screen,
  parameters: { layout: 'fullscreen' },
})

export const Default = meta.story({
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const Empty = meta.story({
  args: { empty: true },
  play: ({ canvasElement }) => expectPage(canvasElement),
})
