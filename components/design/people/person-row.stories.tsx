import type { ReactNode } from 'react'
import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PersonRow } from '@/components/design/people/person-row'
import { boxOf, byTheme, expectApprovedLook } from '@/components/design/story/play'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { Button } from '@/components/design/ui/button'

const TEXT_1 = ['rgb(24, 28, 31)', 'rgb(238, 241, 243)'] as const
const TEXT_2 = ['rgb(92, 108, 116)', 'rgb(139, 162, 173)'] as const

/** The list a row belongs in, as wide as `width`. */
function Rows({
  background,
  children,
  width = 732,
}: {
  background?: string
  children: ReactNode
  width?: number
}) {
  return (
    <ul style={{ background, listStyle: 'none', margin: 0, maxWidth: width, padding: 0 }}>
      {children}
    </ul>
  )
}

const meta = preview.meta({
  title: 'Molecules/Person row',
  component: PersonRow,
  parameters: { layout: 'fullscreen' },
  render: (args) => (
    <Rows>
      <PersonRow {...args} />
    </Rows>
  ),
  args: { href: '/user/fernfan', karma: 12400, name: 'fernfan', src: sampleAvatar(2) },
})

/** A person: a 32px picture, `u/name` and karma. Follow is a slot, left out here. */
export const Normal = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    const name = canvas.getByRole('heading', { name: 'u/fernfan' })
    await expect(getComputedStyle(name).color).toBe(byTheme(TEXT_1[0], TEXT_1[1]))
    await expect(getComputedStyle(name).fontWeight).toBe('600')
    const karma = canvas.getByText('12.4K karma')
    await expect(getComputedStyle(karma).color).toBe(byTheme(TEXT_2[0], TEXT_2[1]))
    await expect(boxOf(canvasElement.querySelector('img')!)).toEqual({ width: 32, height: 32 })
    await expect(canvas.getByRole('link', { name: 'u/fernfan' })).toHaveAttribute(
      'href',
      '/user/fernfan',
    )
    await expect(canvasElement.querySelector('button')).toBeNull()
    await expectApprovedLook(canvasElement, 'person-row-normal', { forcedStates: false })
  },
})

/** With a Follow button at the end; it stays clickable over the row's link. */
export const WithFollow = meta.story({
  name: 'With Follow',
  args: { follow: <Button size="sm">Follow</Button> },
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    await expect(boxOf(canvas.getByRole('button', { name: 'Follow' })).height).toBe(32)
    await expectApprovedLook(canvasElement, 'person-row-with-follow', { forcedStates: false })
  },
})

/** No picture and no karma: a person icon, and no empty line. */
export const Bare = meta.story({
  args: { karma: null, src: null },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('img')).toBeNull()
    await expect(canvasElement.querySelectorAll('p')).toHaveLength(0)
    await expectApprovedLook(canvasElement, 'person-row-bare', { forcedStates: false })
  },
})

/** A long name is cut with an ellipsis, in a 320px box, with Follow still in view. */
export const LongName = meta.story({
  name: 'Long name',
  args: {
    follow: <Button size="sm">Follow</Button>,
    name: 'a_very_long_username_that_keeps_going_and_going',
  },
  render: (args) => (
    <Rows width={320}>
      <PersonRow {...args} />
    </Rows>
  ),
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    const row = canvasElement.querySelector('li')!
    await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth)
    await expect(canvas.getByRole('button', { name: 'Follow' })).toBeVisible()
    await expectApprovedLook(canvasElement, 'person-row-long-name', { forcedStates: false })
  },
})

/** In the side panel the row sits on the panel's fill. */
export const InPanel = meta.story({
  name: 'In the side panel',
  args: { panel: true },
  render: (args) => (
    <Rows background="var(--surface-panel)" width={294}>
      <PersonRow {...args} />
    </Rows>
  ),
  play: async ({ canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    await expect(canvasElement.querySelector('li')).toHaveAttribute('data-panel')
    await expectApprovedLook(canvasElement, 'person-row-in-panel', { forcedStates: false })
  },
})

/**
 * An NSFW result under the blur setting: a blurred picture, and the mark after the name as the
 * search suggestions draw it. A long name is cut short before the mark is.
 *
 * @summary an NSFW row with a blurred picture
 */
export const Nsfw = meta.story({
  name: 'NSFW',
  args: {
    blurred: true,
    name: 'a_very_long_name_that_runs_past_the_row_'.repeat(3),
    nsfw: true,
    src: sampleAvatar(3),
  },
  play: async ({ canvas, canvasElement }) => {
    const word = canvas.getByText('NSFW')
    const mark = word.parentElement!
    const heading = canvas.getByRole('heading')
    await expect(word).toBeVisible()
    await expect(getComputedStyle(mark).color).toBe(
      byTheme('rgb(178, 0, 127)', 'rgb(253, 174, 218)'),
    )
    await expect(getComputedStyle(mark).alignItems).toBe('baseline')
    await expect(heading.parentElement!).toHaveStyle({ alignItems: 'baseline' })
    await expect(mark.getBoundingClientRect().right).toBeLessThanOrEqual(
      canvasElement.getBoundingClientRect().right,
    )
    await expect(heading.scrollWidth).toBeGreaterThan(heading.clientWidth)
    await expect(getComputedStyle(canvasElement.querySelector('img')!).filter).toBe('blur(8px)')
  },
})
