import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { expectScreen } from '@/components/design/story/screen-checks'
import { SuspendedProfile } from '@/components/errors/suspended-profile'
import { ListingBackLink } from '@/components/feed/listing-heading'
import profile from '@/components/profile/profile-page.module.css'

const meta = preview.meta({
  title: 'Pages/Suspended profile',
  component: SuspendedProfile,
  args: { name: 'example_reader' },
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <div className={profile.page}>
        <div className={profile.top}>
          <ListingBackLink href="/home">Home</ListingBackLink>
          <Story />
        </div>
      </div>
    ),
  ],
})

/** @summary a profile Reddit has suspended */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('heading', { level: 1 })).toBeVisible()
    await expectScreen(canvasElement)
  },
})
