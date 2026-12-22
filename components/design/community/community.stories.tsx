import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { Community } from '@/components/design/community/community'
import { boxOf, byTheme, expectApprovedLook, expectTapArea } from '@/components/design/story/play'
import { FORCED_STATES } from '@/components/design/story/pseudo-states'
import { StateTable } from '@/components/design/story/state-table'
import { TEST_PICTURE } from '@/components/design/story/test-picture'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Molecules/Community',
  component: Community,
  args: { href: '/r/PlantClinic', name: 'PlantClinic', src: TEST_PICTURE },
})

/**
 * A link to a community, such as in a post's header. The community's own picture comes
 * first, then `r/` and its name.
 *
 * @summary a community link with its picture
 */
export const Default = meta.story({
  tags: HIDDEN,
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: 'r/PlantClinic' })
    await expect(link).toHaveAttribute('href', '/r/PlantClinic')
    // reddit.com's community link is 32px high with a 24px picture and plain text.
    await expect(getComputedStyle(link).height).toBe('32px')
    await expect(boxOf(link.querySelector('img')!)).toEqual({
      width: 24,
      height: 24,
    })
    await expect(getComputedStyle(link).color).toBe(
      byTheme('rgb(51, 61, 66)', 'rgb(183, 202, 212)'),
    )
    await expectTapArea(link)
  },
})

/**
 * Use it for a community with no picture. Reddit's round "r/" icon fills the 24px circle in
 * the link's text color, with no background.
 *
 * @summary a community link without a picture
 */
export const NoPicture = meta.story({
  name: 'No picture',
  tags: HIDDEN,
  args: { src: undefined },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('img')).toBeNull()
    const icon = canvasElement.querySelector('svg')!
    await expect(boxOf(icon)).toEqual({ width: 24, height: 24 })
    await expect(getComputedStyle(icon).color).toBe(
      byTheme('rgb(51, 61, 66)', 'rgb(183, 202, 212)'),
    )
    await expect(getComputedStyle(icon.parentElement!).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  },
})

/**
 * Pass the community's own `color` and the "r/" icon is drawn in it.
 *
 * @summary a community link without a picture, in the community's color
 */
export const NoPictureWithColor = meta.story({
  name: 'No picture, with a color',
  tags: HIDDEN,
  args: { color: '#ff4500', src: undefined },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('img')).toBeNull()
    await expect(getComputedStyle(canvasElement.querySelector('svg')!).color).toBe(
      'rgb(255, 69, 0)',
    )
  },
})

/** The community link in the three states. */
export const AllStates = meta.story({
  name: 'All states',
  tags: ['!manifest'],
  parameters: { ...FORCED_STATES },
  play: async ({ canvasElement }) => {
    await expectApprovedLook(canvasElement, 'community-all-states', { pressed: false })
  },
  render: () => {
    const states = ['Normal', 'Pressed', 'Focused']
    return (
      <StateTable
        columns={states}
        note="A picture and a plain name. It has no background."
        rows={[
          {
            label: 'With a picture',
            cells: states.map((state) => (
              <Community href="/r/PlantClinic" key={state} name="PlantClinic" src={TEST_PICTURE} />
            )),
          },
          {
            label: 'No picture',
            cells: states.map((state) => (
              <Community href="/r/PlantClinic" key={state} name="PlantClinic" />
            )),
          },
          {
            label: 'No picture, with a color',
            cells: states.map((state) => (
              <Community color="#ff4500" href="/r/PlantClinic" key={state} name="PlantClinic" />
            )),
          },
        ]}
        title="Community"
      />
    )
  },
})

/**
 * A profile's community, which Reddit names `u_<username>`, reads as the person.
 *
 * @summary a profile's community, named as the person
 */
export const Profile = meta.story({
  tags: HIDDEN,
  args: { href: '/user/fernfan', name: 'u_fernfan' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'u/fernfan' })).toHaveAttribute(
      'href',
      '/user/fernfan',
    )
  },
})

/**
 * A profile with no picture shows the person avatar, not the "r/" icon.
 *
 * @summary a profile with no picture
 */
export const ProfileNoPicture = meta.story({
  name: 'Profile, no picture',
  tags: HIDDEN,
  args: { href: '/user/fernfan', name: 'u_fernfan', src: null },
  play: async ({ canvasElement }) => {
    const picture = canvasElement.querySelector('svg')!.parentElement!
    await expect(getComputedStyle(picture).backgroundColor).toBe(
      byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'),
    )
  },
})
