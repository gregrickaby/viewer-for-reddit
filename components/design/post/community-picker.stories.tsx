import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommunityPicker } from '@/components/design/post/community-picker'
import { sampleAvatar } from '@/components/design/story/sample-media'

const meta = preview.meta({
  title: 'Molecules/Community picker',
  component: CommunityPicker,
  args: {
    id: 'story-picker',
    communities: [
      { name: 'DogTraining', icon: sampleAvatar(2) },
      { name: 'Photography', icon: sampleAvatar(4) },
      { name: 'PugLife', icon: null },
    ],
  },
})

/** @summary before a community is picked */
export const None = meta.story({
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: 'Select Community' })
    await expect(button).toHaveAttribute('popovertarget', 'story-picker')
  },
})

/** @summary with the post's community on the button */
export const Picked = meta.story({
  args: { id: 'story-picked', selected: { name: 'Photography', icon: sampleAvatar(4) } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'r/Photography' })).toBeVisible()
  },
})

/** @summary each community is a link to its form */
export const Open = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { id: 'story-open' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Select Community' }))
    await expect(canvas.getByRole('link', { name: 'r/PugLife' })).toHaveAttribute(
      'href',
      '/r/PugLife/submit',
    )
  },
})
