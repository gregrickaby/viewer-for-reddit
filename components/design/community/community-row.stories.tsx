import type { ReactNode } from 'react'
import { expect, waitFor, within } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommunityRow } from '@/components/design/community/community-row'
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

/** The part of a story that shows one case. */
function caseOf(canvasElement: HTMLElement, name: string) {
  return canvasElement.querySelector<HTMLElement>(`[data-case="${name}"]`)!
}

const meta = preview.meta({
  title: 'Molecules/Community row',
  component: CommunityRow,
  parameters: { layout: 'fullscreen' },
  render: (args) => (
    <Rows>
      <CommunityRow {...args} />
    </Rows>
  ),
  args: {
    description: 'Where people share how they grow ferns, orchids and everything in between.',
    href: '/r/gardening',
    join: <Button size="sm">Join</Button>,
    members: 35200,
    name: 'gardening',
    src: sampleAvatar(1),
  },
})

/** A community: a 32px picture, `r/name`, the description, the members and a Join button at the end. */
export const Normal = meta.story({
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    const name = canvas.getByRole('heading', { name: 'r/gardening' })
    await expect(getComputedStyle(name).color).toBe(byTheme(TEXT_1[0], TEXT_1[1]))
    await expect(getComputedStyle(name).fontWeight).toBe('600')
    await expect(getComputedStyle(name).fontSize).toBe('14px')
    const members = canvas.getByText('35.2K members')
    await expect(getComputedStyle(members).color).toBe(byTheme(TEXT_2[0], TEXT_2[1]))
    await expect(boxOf(canvasElement.querySelector('img')!)).toEqual({ width: 32, height: 32 })
    await expect(boxOf(canvas.getByRole('button', { name: 'Join' })).height).toBe(32)
    await expect(canvas.getByRole('link', { name: 'r/gardening' })).toHaveAttribute(
      'href',
      '/r/gardening',
    )
    await expectApprovedLook(canvasElement, 'community-row-normal', { forcedStates: false })
  },
})

/** A member sees Joined, and a community with no picture shows Reddit's round "r/" icon. */
export const JoinedNoPicture = meta.story({
  name: 'Joined, no picture',
  args: {
    color: '#46d160',
    join: (
      <Button size="sm" variant="outlined">
        Joined
      </Button>
    ),
    src: null,
  },
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    await expect(canvas.getByRole('button', { name: 'Joined' })).toBeVisible()
    await expect(canvasElement.querySelector('img')).toBeNull()
    await expect(boxOf(canvasElement.querySelector('svg')!)).toEqual({ width: 32, height: 32 })
    await expectApprovedLook(canvasElement, 'community-row-joined', { forcedStates: false })
  },
})

/** No description, no members and no Join: nothing empty is drawn. */
export const Bare = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { description: null, join: undefined, members: null },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('p')).toHaveLength(0)
    await expect(canvasElement.querySelector('button')).toBeNull()
  },
})

/** A long name is cut with an ellipsis and a long description stops at two lines, in a 320px box. */
export const LongText = meta.story({
  name: 'Long text',
  args: {
    description:
      'A very long description that goes on and on about everything the community is for, who may post, what to read first, and why the rules matter, well past two lines of text.',
    name: 'AskReallyLongSubredditNamesThatKeepGoingAndGoing',
  },
  render: (args) => (
    <Rows width={320}>
      <CommunityRow {...args} />
    </Rows>
  ),
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    const row = canvasElement.querySelector('li')!
    await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth)
    await expect(canvas.getByRole('button', { name: 'Join' })).toBeVisible()
    const description = canvasElement.querySelector('p')!
    const lineHeight = parseFloat(getComputedStyle(description).lineHeight)
    await expect(Math.round(boxOf(description).height / lineHeight)).toBeLessThanOrEqual(2)
    await expectApprovedLook(canvasElement, 'community-row-long-text', { forcedStates: false })
  },
})

/** In the side panel the row sits on the panel's fill. */
export const InPanel = meta.story({
  name: 'In the side panel',
  args: { description: null, panel: true },
  render: (args) => (
    <Rows background="var(--surface-panel)" width={294}>
      <CommunityRow {...args} />
    </Rows>
  ),
  play: async ({ canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    await expect(canvasElement.querySelector('li')).toHaveAttribute('data-panel')
    await expectApprovedLook(canvasElement, 'community-row-in-panel', { forcedStates: false })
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

/**
 * The community's own title, as a muted line under the name. A very long one, in a 320px box,
 * stops at two lines.
 *
 * @summary rows with a short and a very long tagline
 */
export const WithTagline = meta.story({
  name: 'Taglines',
  args: { tagline: 'Growing things, indoors and out' },
  render: (args) => (
    <>
      <div data-case="short">
        <Rows>
          <CommunityRow {...args} />
        </Rows>
      </div>
      <div data-case="long">
        <Rows width={320}>
          <CommunityRow {...args} tagline={`Growing things ${'unbroken'.repeat(30)}`} />
        </Rows>
      </div>
    </>
  ),
  play: async ({ canvasElement }) => {
    const short = within(caseOf(canvasElement, 'short'))
    const tagline = short.getByText('Growing things, indoors and out')
    await expect(tagline).toBeVisible()
    await expect(getComputedStyle(tagline).color).toBe(byTheme(TEXT_2[0], TEXT_2[1]))

    const long = caseOf(canvasElement, 'long')
    const row = long.querySelector('li')!
    const longTagline = within(long).getByText(/^Growing things unbroken/)
    await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth)
    await expect(boxOf(longTagline).height).toBeLessThanOrEqual(32)
  },
})

/** A person among related communities: the name reads `u/name` and leads to the profile. */
export const Person = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { href: '/user/fern_keeper', name: 'fern_keeper', person: true, panel: true },
  render: (args) => (
    <Rows width={316}>
      <CommunityRow {...args} />
    </Rows>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'u/fern_keeper' })).toHaveAttribute(
      'href',
      '/user/fern_keeper',
    )
  },
})
