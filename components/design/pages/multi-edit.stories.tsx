import preview from '@/.storybook/preview'
import multis from '@/app/(app)/multis/multis.module.css'
import { SettingsSection } from '@/components/design/settings/settings-section'
import { AppFrame, expectPage } from '@/components/design/story/page-frame'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { Button, ButtonLink } from '@/components/design/ui/button'
import { Choice } from '@/components/design/ui/choice'
import { ListRow, ListRows } from '@/components/design/ui/list-row'
import { TextField } from '@/components/design/ui/text-field'
import listing from '@/components/feed/listing-feed.module.css'
import { ListingBackLink, ListingTitle } from '@/components/feed/listing-heading'

function Screen() {
  return (
    <AppFrame current={null}>
      <div className={`${listing.page} ${multis.headings}`}>
        <ListingBackLink href="/multis">Custom feeds</ListingBackLink>
        <ListingTitle title="Cozy corners" />
        <div className={multis.links}>
          <ButtonLink href="/m/cozy_corners" variant="secondary">
            View feed
          </ButtonLink>
        </div>
        <SettingsSection title="Details">
          <form className={multis.form}>
            <TextField defaultValue="Cozy corners" label="Name" name="displayName" />
            <TextField label="Description" multiline name="description" rows={3} />
            <fieldset className={multis.choices}>
              <legend>Who can see it</legend>
              {['Only me', 'Anyone', 'Anyone with the link'].map((label, index) => (
                <Choice
                  defaultChecked={index === 0}
                  key={label}
                  label={label}
                  name="visibility"
                  value={label}
                />
              ))}
            </fieldset>
            <div>
              <Button type="button" variant="primary">
                Save
              </Button>
            </div>
          </form>
        </SettingsSection>
        <SettingsSection title="Communities (2)">
          <form className={multis.inline}>
            <TextField
              hint="Like r/pics or u/spez"
              label="Add a community or person"
              name="subreddit"
            />
            <Button type="button" variant="primary">
              Add
            </Button>
          </form>
          <ListRows>
            {['PugLife', 'houseplants'].map((name, index) => (
              <ListRow
                actions={<Button variant="secondary">Remove</Button>}
                community
                href={`/r/${name}`}
                key={name}
                name={`r/${name}`}
                src={sampleAvatar(index + 1)}
              />
            ))}
          </ListRows>
        </SettingsSection>
        <SettingsSection title="Delete custom feed">
          <p className={multis.help}>
            Deleting removes the custom feed, not the communities in it.
          </p>
          <div className={multis.links}>
            <Button variant="secondary">Delete Cozy corners…</Button>
          </div>
        </SettingsSection>
      </div>
    </AppFrame>
  )
}

const meta = preview.meta({
  title: 'Pages/Multireddits/Editing',
  component: Screen,
  parameters: { layout: 'fullscreen' },
})

export const Default = meta.story({
  play: ({ canvasElement }) => expectPage(canvasElement),
})
