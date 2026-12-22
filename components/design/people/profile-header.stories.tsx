import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { ProfileHeader, ProfileHeaderSkeleton } from '@/components/design/people/profile-header'
import { boxOf, byTheme, expectApprovedLook } from '@/components/design/story/play'
import { sampleAvatar } from '@/components/design/story/sample-media'

const meta = preview.meta({
  title: 'Organisms/Profile header',
  parameters: { layout: 'fullscreen' },
  component: ProfileHeader,
  args: { name: 'fernfan', avatar: sampleAvatar(2), nsfw: false },
})

/** Nothing sticks out sideways: the header and everything in it fits its own width. */
async function expectNoOverflow(header: HTMLElement) {
  const right = header.getBoundingClientRect().right + 0.5
  await expect(header.scrollWidth).toBeLessThanOrEqual(Math.ceil(header.clientWidth))
  for (const element of header.querySelectorAll('*')) {
    await expect(element.getBoundingClientRect().right).toBeLessThanOrEqual(right)
  }
}

async function expectPicturesLoaded(canvasElement: HTMLElement) {
  for (const picture of canvasElement.querySelectorAll('img')) {
    await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
  }
}

/**
 * A person's header: a 64px round picture with a 3px ring, the name as the page's one `h1`
 * (700, 24/28), and `u/name` under it (600, 14/20). The block is 96px tall with 16px around it.
 *
 * @summary a person's header with picture, name and u/name
 */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const header = canvasElement.querySelector('header')!
    await expect(canvasElement.querySelectorAll('h1')).toHaveLength(1)
    const h1 = canvas.getByRole('heading', { level: 1, name: 'fernfan' })
    await expect(canvas.getByText('u/fernfan')).toBeVisible()
    await expect(getComputedStyle(h1).fontSize).toBe('24px')
    await expect(getComputedStyle(h1).fontWeight).toBe('700')
    await expect(getComputedStyle(h1).lineHeight).toBe('28px')
    await expect(getComputedStyle(h1).color).toBe(byTheme('rgb(51, 61, 66)', 'rgb(183, 202, 212)'))
    const handle = getComputedStyle(canvas.getByText('u/fernfan'))
    await expect(handle.fontWeight).toBe('600')
    await expect(handle.fontSize).toBe('14px')
    await expect(handle.color).toBe(byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'))

    const avatar = header.querySelector('span')!
    await expect(boxOf(avatar)).toEqual({ width: 64, height: 64 })
    await expect(getComputedStyle(avatar).borderTopWidth).toBe('3px')
    await expect(getComputedStyle(avatar).borderRadius).toBe('999px')
    await expect(boxOf(header).height).toBe(96)
    await expect(
      Math.round(avatar.getBoundingClientRect().left - header.getBoundingClientRect().left),
    ).toBe(16)
    await expect(
      Math.round(h1.getBoundingClientRect().left - avatar.getBoundingClientRect().right),
    ).toBe(16)
    await expectNoOverflow(header)
    await expectPicturesLoaded(canvasElement)
    await expectApprovedLook(canvasElement, 'profile-header-default', { forcedStates: false })
  },
})

/**
 * An account with no picture gets the round person icon.
 *
 * @summary a header with no picture
 */
export const NoAvatar = meta.story({
  name: 'No picture',
  args: { avatar: null },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('img')).toBeNull()
    await expect(canvasElement.querySelector('header svg')).not.toBeNull()
    await expectApprovedLook(canvasElement, 'profile-header-no-picture', { forcedStates: false })
  },
})

/**
 * An adult account: the NSFW label shares the `u/name` line.
 *
 * @summary a header with the NSFW label
 */
export const Nsfw = meta.story({
  name: 'NSFW',
  args: { nsfw: true },
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    const label = canvas.getByText('NSFW')
    const handle = canvas.getByText('u/fernfan')
    await expect(
      Math.abs(label.getBoundingClientRect().top - handle.getBoundingClientRect().top),
    ).toBeLessThan(6)
    await expect(label.getBoundingClientRect().left).toBeGreaterThan(
      handle.getBoundingClientRect().right,
    )
    await expectApprovedLook(canvasElement, 'profile-header-nsfw', { forcedStates: false })
  },
})

/**
 * A suspended account: no picture, and a line of explanation under the name.
 *
 * @summary a header for a suspended account
 */
export const Suspended = meta.story({
  args: { avatar: null, note: 'This account has been suspended by Reddit.' },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByText('This account has been suspended by Reddit.')).toBeVisible()
    await expect(canvasElement.querySelectorAll('h1')).toHaveLength(1)
    await expectApprovedLook(canvasElement, 'profile-header-suspended', { forcedStates: false })
  },
})

/**
 * A 30-character name with no break points. It wraps inside the header, never sideways, on a
 * 320px screen too: the story viewports start at 390px, so on a phone the header sits in a 320px
 * box.
 *
 * @summary a header with a long name
 */
export const LongName = meta.story({
  name: 'Long name',
  args: { name: 'a_very_long_account_name_x_y_zz' },
  render: (args) => (
    <div style={{ maxWidth: 320 }}>
      <ProfileHeader {...args} />
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    await expect(canvas.getByRole('heading', { level: 1 })).toBeVisible()
    await expectNoOverflow(canvasElement.querySelector('header')!)
    await expectApprovedLook(canvasElement, 'profile-header-long-name', { forcedStates: false })
  },
})

/**
 * The placeholder is as tall as a header and tells assistive technology it is loading.
 *
 * @summary a loading placeholder for the profile header
 */
export const Loading = meta.story({
  render: () => <ProfileHeaderSkeleton />,
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector('[aria-busy="true"]')!
    await expect(root).toHaveTextContent('Loading profile…')
    await expect(boxOf(root).height).toBe(96)
  },
})
