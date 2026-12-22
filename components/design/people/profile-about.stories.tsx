import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { ProfileAbout } from '@/components/design/people/profile-about'
import { boxOf, byTheme, expectApprovedLook } from '@/components/design/story/play'
import { Button } from '@/components/design/ui/button'
import { FormattedText } from '@/components/design/ui/formatted-text'

const meta = preview.meta({
  title: 'Organisms/Profile about',
  parameters: { layout: 'padded' },
  component: ProfileAbout,
  args: {
    name: 'fernfan',
    follow: <Button size="sm">Follow</Button>,
    karma: '731',
    karmaDetail: '500 post karma, 231 comment karma',
    redditAge: '4 y',
    cakeDay: 'March 3, 2022',
    bio: (
      <FormattedText place="post">
        <p>I grow ferns on a north-facing balcony.</p>
      </FormattedText>
    ),
  },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 316 }}>
        <Story />
      </div>
    ),
  ],
})

function isWide() {
  return matchMedia('(width >= 768px)').matches
}

/**
 * Whether the element takes up room on the page. `toBeVisible` treats everything but the summary of
 * a closed `details` as hidden, even where CSS shows it, so the wide layout can't use it.
 */
function drawn(element: Element) {
  const box = element.getBoundingClientRect()
  return box.width > 0 && box.height > 0 && element.checkVisibility()
}

/** Phone: the box is folded, and opening it shows what the side panel shows. */
async function openOnPhone(canvasElement: HTMLElement) {
  const details = canvasElement.querySelector('details')!
  if (!isWide()) details.open = true
  return details
}

/**
 * From 768px a side panel on the panel fill (#F6F8F9, black in dark) with 16px around it and 16px
 * corners: the name (700, 16/20), the Follow slot 12px under it, then Karma, Reddit Age and
 * Cake day in two columns with 24px between rows, each number (600, 14/20) over its label (400, 12/16), then
 * the bio. Under 768px a folded "About" row, 56px tall, opens with the same facts.
 *
 * @summary the side panel on a wide screen, a folded About box on a phone
 */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const region = canvas.getByRole('region', { name: 'About' })
    const wide = isWide()
    const summary = canvasElement.querySelector('summary')!
    if (wide) {
      await expect(summary).not.toBeVisible()
      await expect(drawn(canvas.getByRole('heading', { level: 2, name: 'fernfan' }))).toBe(true)
      await expect(drawn(canvas.getByText('731'))).toBe(true)
      await expect(drawn(canvas.getByText('Karma'))).toBe(true)
      await expect(drawn(canvas.getByText('Reddit Age'))).toBe(true)
      await expect(drawn(canvas.getByText('I grow ferns on a north-facing balcony.'))).toBe(true)
      await expect(drawn(canvas.getByRole('button', { name: 'Follow' }))).toBe(true)
    } else {
      await expect(boxOf(summary).height).toBe(56)
      await expect(drawn(canvas.getByText('Karma'))).toBe(false)
      await openOnPhone(canvasElement)
      await expect(drawn(canvas.getByText('Karma'))).toBe(true)
    }
    await expect(getComputedStyle(region.querySelector('details')!).backgroundColor).toBe(
      byTheme('rgb(246, 248, 249)', 'rgb(0, 0, 0)'),
    )
    await expect(getComputedStyle(region.querySelector('details')!).borderRadius).toBe('16px')
    const name = getComputedStyle(canvas.getByRole('heading', { level: 2, name: 'fernfan' }))
    await expect(name.fontWeight).toBe('700')
    await expect(name.fontSize).toBe('16px')
    const value = getComputedStyle(canvas.getByText('731'))
    await expect(value.fontWeight).toBe('600')
    await expect(value.fontSize).toBe('14px')
    await expect(getComputedStyle(canvas.getByText('Karma')).fontSize).toBe('12px')
    await expect(canvas.getByText('731').getAttribute('title')).toBe(
      '500 post karma, 231 comment karma',
    )
    await expect(canvas.getByText('4 y').getAttribute('title')).toBeNull()
    // The number is above its label.
    await expect(canvas.getByText('731').getBoundingClientRect().bottom).toBeLessThanOrEqual(
      canvas.getByText('Karma').getBoundingClientRect().top + 1,
    )
    await expectApprovedLook(canvasElement, 'profile-about-default', { forcedStates: false })
  },
})

/**
 * The cake day is read as text under its own label, so a touch screen shows it too.
 *
 * @summary the cake day as a visible fact
 */
export const CakeDay = meta.story({
  name: 'Cake day',
  play: async ({ canvas, canvasElement }) => {
    await openOnPhone(canvasElement)
    await expect(drawn(canvas.getByText('Cake day'))).toBe(true)
    await expect(drawn(canvas.getByText('March 3, 2022'))).toBe(true)
  },
})

/**
 * Your own profile: no Follow, so the name opens straight onto the facts.
 *
 * @summary the panel without a Follow button
 */
export const OwnProfile = meta.story({
  name: 'Own profile',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { follow: null },
  play: async ({ canvas, canvasElement }) => {
    await openOnPhone(canvasElement)
    await expect(canvas.queryByRole('button', { name: 'Follow' })).toBeNull()
    await expect(drawn(canvas.getByText('Karma'))).toBe(true)
    await expectApprovedLook(canvasElement, 'profile-about-own-profile', { forcedStates: false })
  },
})

/**
 * An account with no bio and no known karma or age: only the name and Follow stay, and no empty
 * list is drawn.
 *
 * @summary the panel with the optional parts missing
 */
export const Minimal = meta.story({
  args: {
    bio: null,
    karma: undefined,
    karmaDetail: undefined,
    redditAge: undefined,
    cakeDay: undefined,
  },
  play: async ({ canvas, canvasElement }) => {
    await openOnPhone(canvasElement)
    await expect(canvasElement.querySelector('dl')).toBeNull()
    await expect(drawn(canvas.getByRole('heading', { level: 2, name: 'fernfan' }))).toBe(true)
    await expectApprovedLook(canvasElement, 'profile-about-minimal', { forcedStates: false })
  },
})

/**
 * A long name and a long bio wrap inside the panel: nothing sticks out sideways, on a 320px
 * screen too.
 *
 * @summary the panel with long text
 */
export const LongText = meta.story({
  name: 'Long text',
  args: {
    name: 'a_very_long_account_name_x_y_zz',
    karma: '1,234,567',
    bio: (
      <FormattedText place="post">
        <p>
          I grow ferns, mosses and other shade plants on a north-facing balcony and write about what
          works and what does not,
          https://example.com/a-long-address-that-has-no-break-points-at-all
        </p>
      </FormattedText>
    ),
  },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 320 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const details = await openOnPhone(canvasElement)
    const box = details.getBoundingClientRect()
    await expect(details.scrollWidth).toBeLessThanOrEqual(Math.ceil(details.clientWidth))
    for (const element of details.querySelectorAll('*')) {
      await expect(element.getBoundingClientRect().right).toBeLessThanOrEqual(box.right + 0.5)
    }
    await expectApprovedLook(canvasElement, 'profile-about-long-text', { forcedStates: false })
  },
})

/**
 * The phone's folded box opens and closes when its row is pressed, and shows a focus
 * ring. It is a native `details`, so it works without JavaScript.
 *
 * @summary the folded About box opening and closing
 */
export const Folded = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  play: async ({ canvas, canvasElement, userEvent }) => {
    if (isWide()) return
    const summary = canvasElement.querySelector('summary')!
    const details = canvasElement.querySelector('details')!
    await expect(details.open).toBe(false)
    summary.focus()
    await expect(getComputedStyle(summary).outlineStyle).toBe('solid')
    await userEvent.click(summary)
    await expect(details.open).toBe(true)
    await expect(drawn(canvas.getByText('Reddit Age'))).toBe(true)
    await userEvent.click(summary)
    await expect(details.open).toBe(false)
  },
})
