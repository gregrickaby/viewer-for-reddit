import type { ReactNode } from 'react'
import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { SearchPost } from '@/components/design/search/search-post'
import { boxOf, byTheme, expectApprovedLook } from '@/components/design/story/play'
import {
  sampleAvatar,
  sampleThumbnail,
  sampleThumbnailBlurred,
} from '@/components/design/story/sample-media'

const TEXT_1 = ['rgb(24, 28, 31)', 'rgb(238, 241, 243)'] as const
const TEXT_2 = ['rgb(92, 108, 116)', 'rgb(139, 162, 173)'] as const

/** The list a row belongs in, as wide as `width`. */
function Rows({ children, width = 732 }: { children: ReactNode; width?: number }) {
  return <ul style={{ listStyle: 'none', margin: 0, maxWidth: width, padding: 0 }}>{children}</ul>
}

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Molecules/Search post',
  component: SearchPost,
  parameters: { layout: 'fullscreen' },
  render: (args) => (
    <Rows>
      <SearchPost {...args} />
    </Rows>
  ),
  args: {
    commentCount: 12,
    community: 'gardening',
    communityHref: '/r/gardening',
    communitySrc: sampleAvatar(1),
    dateTime: '2026-12-16T10:00:00Z',
    href: '/r/gardening/comments/abc123/why_do_my_fern_tips_turn_brown',
    postId: 'abc123',
    score: 5,
    thumb: { blurred: sampleThumbnailBlurred(1), src: sampleThumbnail(1) },
    time: '5d ago',
    title: 'Why do my fern tips turn brown every winter?',
  },
})

function isWide() {
  return matchMedia('(width >= 768px)').matches
}

/** Waits for the pictures, so a screenshot never catches them half loaded. */
async function expectPicturesLoaded(canvasElement: HTMLElement) {
  for (const picture of canvasElement.querySelectorAll('img')) {
    await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
  }
}

/**
 * A post result with a picture: the community and age, the title, "5 votes · 12 comments" and a
 * 120x90 picture at the end (80x60 on a phone) with 8px corners. The row has no vote or save
 * button, and the title's link covers it.
 *
 * @summary a search result post with a thumbnail
 */
export const WithThumbnail = meta.story({
  name: 'With a thumbnail',
  play: async ({ canvas, canvasElement }) => {
    await expectPicturesLoaded(canvasElement)
    const title = canvas.getByRole('heading', { name: /fern tips/ })
    await expect(getComputedStyle(title).color).toBe(byTheme(TEXT_1[0], TEXT_1[1]))
    await expect(getComputedStyle(title).fontWeight).toBe('600')
    await expect(getComputedStyle(title).fontSize).toBe(isWide() ? '18px' : '16px')
    const counts = canvas.getByText('5 votes · 12 comments')
    await expect(getComputedStyle(counts).color).toBe(byTheme(TEXT_2[0], TEXT_2[1]))
    await expect(getComputedStyle(counts).fontSize).toBe('12px')
    await expect(canvas.getByText('5d ago')).toBeVisible()
    await expect(canvas.queryAllByRole('button')).toHaveLength(0)
    const thumbnail = canvasElement.querySelector<HTMLElement>('li > div:last-child')!
    await expect(boxOf(thumbnail)).toEqual(
      isWide() ? { width: 120, height: 90 } : { width: 80, height: 60 },
    )
    await expect(getComputedStyle(thumbnail).borderTopLeftRadius).toBe('8px')
    // The thumbnail is at the row's end, and the row is the title link's size.
    const row = canvasElement.querySelector('li')!
    await expect(
      Math.round(row.getBoundingClientRect().right - thumbnail.getBoundingClientRect().right),
    ).toBe(16)
    const link = canvas.getByRole('link', { name: /fern tips/ })
    await expect(boxOf(row).height).toBeGreaterThan(0)
    await expect(getComputedStyle(link, '::after').position).toBe('absolute')
    await expectApprovedLook(canvasElement, 'search-post-with-thumbnail', { forcedStates: false })
  },
})

/** A post with no picture leaves the box out, and the text takes the full width. */
export const NoThumbnail = meta.story({
  name: 'No thumbnail',
  args: { thumb: null },
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    await expect(canvas.getByText('5 votes · 12 comments')).toBeVisible()
    await expect(canvasElement.querySelector('[class*="thumbnail"]')).toBeNull()
    await expectApprovedLook(canvasElement, 'search-post-no-thumbnail', { forcedStates: false })
  },
})

/** One vote and one comment are singular. */
export const Singular = meta.story({
  tags: HIDDEN,
  args: { commentCount: 1, score: 1, thumb: null },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('1 vote · 1 comment')).toBeVisible()
  },
})

/** A community that hides its scores shows only the comments. */
export const HiddenScore = meta.story({
  name: 'Hidden score',
  tags: HIDDEN,
  args: { score: null, thumb: null },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('12 comments')).toBeVisible()
    await expect(canvas.queryByText(/vote/)).toBeNull()
  },
})

/** A community with no picture shows Reddit's round "r/" icon. */
export const NoCommunityPicture = meta.story({
  name: 'No community picture',
  tags: HIDDEN,
  args: { communityColor: '#46d160', communitySrc: null, thumb: null },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('link', { name: 'r/gardening' })).toBeVisible()
    await expect(canvasElement.querySelector('img')).toBeNull()
    await expectApprovedLook(canvasElement, 'search-post-no-community-picture', {
      forcedStates: false,
    })
  },
})

const LONG_TITLE =
  'Why do the tips of my Boston fern fronds turn brown and crispy every single winter, even though I mist them daily, keep them away from the radiator, and water them whenever the top of the soil feels dry to the touch, and what else could I possibly try before I give up on it?'

/** A title of any length stops at three lines, and a long community name is cut with an ellipsis. */
export const LongText = meta.story({
  name: 'Long text',
  args: { community: 'AskReallyLongSubredditNamesThatKeepGoingAndGoing', title: LONG_TITLE },
  render: (args) => (
    // 320px is the narrowest screen the phone layout has to hold.
    <Rows width={320}>
      <SearchPost {...args} />
    </Rows>
  ),
  play: async ({ canvas, canvasElement }) => {
    await expectPicturesLoaded(canvasElement)
    const title = canvas.getByRole('heading', { name: /Boston fern/ })
    const lineHeight = parseFloat(getComputedStyle(title).lineHeight)
    await expect(Math.round(boxOf(title).height / lineHeight)).toBe(3)
    const row = canvasElement.querySelector('li')!
    await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth)
    await expectApprovedLook(canvasElement, 'search-post-long-text', { forcedStates: false })
  },
})

/** A marked post: the thumbnail is covered, and the NSFW mark sits under the title. */
export const Nsfw = meta.story({
  name: 'NSFW',
  args: { gate: true, nsfw: true },
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    await expect(canvas.getByText('NSFW')).toBeVisible()
    await expect(canvasElement.querySelector('li > div:last-child img')).not.toHaveAttribute(
      'src',
      expect.stringMatching(/\/thumb-1\.jpg/),
    )
    await expectApprovedLook(canvasElement, 'search-post-nsfw', { forcedStates: false })
  },
})

/** A spoiler post covers its thumbnail too, and says so. */
export const Spoiler = meta.story({
  args: { gate: true, spoiler: true },
  play: async ({ canvas, canvasElement }) => {
    for (const picture of canvasElement.querySelectorAll('img')) {
      await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
    }
    await expect(canvas.getByText('Spoiler')).toBeVisible()
    await expectApprovedLook(canvasElement, 'search-post-spoiler', { forcedStates: false })
  },
})
