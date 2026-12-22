import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommunityPicker } from '@/components/design/post/community-picker'
import { expectTapArea } from '@/components/design/story/play'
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
    await expectTapArea(button)
  },
})

/** @summary with the post's community on the button */
export const Picked = meta.story({
  args: { id: 'story-picked', selected: { name: 'Photography', icon: sampleAvatar(4) } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'r/Photography' })).toBeVisible()
  },
})

/** @summary with no community to offer, a way to find one */
export const Nothing = meta.story({
  name: 'No communities',
  args: { id: 'story-nothing', communities: [] },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Select Community' }))
    const link = canvas.getByRole('link', { name: 'Search communities' })
    await expect(link).toHaveAttribute('href', '/search')
    await expect(canvas.getByText(/No communities to show/)).toBeVisible()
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

    const list = canvas.getByRole('list')
    await expect(getComputedStyle(list).scrollbarWidth).toBe('thin')
    await expect(getComputedStyle(list).scrollbarGutter).toBe('stable')

    // Under 768px the list is a sheet across the bottom of the screen.
    if (window.innerWidth < 768) return
    const button = canvas.getByRole('button', { name: 'Select Community' })
    const panel = list.closest('dialog')!.firstElementChild!
    await waitFor(() =>
      expect(Math.round(panel.getBoundingClientRect().left)).toBe(
        Math.round(button.getBoundingClientRect().left),
      ),
    )
  },
})

/** @summary a profile's community on the button, named as the person */
export const Profile = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { id: 'story-profile', selected: { name: 'u_fernfan', icon: sampleAvatar(1) } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'u/fernfan' })).toBeVisible()
  },
})
