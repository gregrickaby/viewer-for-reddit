import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import {
  CommunityHighlights,
  type CommunityHighlight,
} from '@/components/design/community/community-highlights'
import {
  boxOf,
  byTheme,
  expectApprovedLook,
  expectTapArea,
  interact,
  withMoves,
} from '@/components/design/story/play'
import { sampleAvatar, sampleImage, sampleThumbnail } from '@/components/design/story/sample-media'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Organisms/Community highlights',
  component: CommunityHighlights,
  parameters: { layout: 'fullscreen' },
})

const RELEASE: CommunityHighlight = {
  id: 'a1',
  title: 'React 19.3 is out: what changed and how to upgrade',
  href: '/r/reactjs/comments/a1/react_193_is_out',
  votes: 179,
  comments: 24,
  thumbnail: sampleThumbnail(1),
  author: { name: 'react_team', src: sampleAvatar(1) },
}

const ITEMS: CommunityHighlight[] = [
  RELEASE,
  {
    id: 'b2',
    title: 'Monthly job thread',
    href: '/r/reactjs/comments/b2/monthly_job_thread',
    votes: 52,
    comments: 310,
    thumbnail: sampleImage('3-2').src,
    author: { name: 'AutoModerator' },
  },
  {
    id: 'c3',
    title: 'Read the rules before you post',
    href: '/r/reactjs/comments/c3/read_the_rules',
    votes: 1204,
    comments: 8,
    thumbnail: sampleImage('1-1').src,
    author: { name: 'fernfan', src: sampleAvatar(2) },
  },
  {
    id: 'd4',
    title: 'Questions about Server Components go here',
    href: '/r/reactjs/comments/d4/server_components_questions',
    votes: 87,
    comments: 143,
    thumbnail: sampleThumbnail(1),
    author: { name: 'moss_oak', src: sampleAvatar(3) },
  },
]

/** The highlight cards, whose box is the `<a>` inside each `<li>`. */
function cards(canvasElement: HTMLElement) {
  return [...canvasElement.querySelectorAll<HTMLElement>('ul > li > a')]
}

async function expectPicturesLoaded(canvasElement: HTMLElement) {
  // A card scrolled out of view keeps its lazy picture unloaded, so only the ones well inside the screen count, and a narrow card hides its author's picture.
  for (const img of canvasElement.querySelectorAll('img')) {
    if (!img.checkVisibility() || img.getBoundingClientRect().left > innerWidth - 48) continue
    await waitFor(() => expect(img.complete && img.naturalWidth > 0).toBe(true))
  }
}

/**
 * One highlight fills the row: the card is wide, 120px tall, with a 120 by 102 picture at its
 * left and the title, the counts and the author at its right. The heading row above it is 32px
 * and folds the row.
 *
 * @summary a community's one pinned post as a wide card
 */
export const One = meta.story({
  args: { items: [RELEASE] },
  play: async ({ canvas, canvasElement }) => {
    await expectPicturesLoaded(canvasElement)
    const root = canvasElement.querySelector('details')!
    await expect(root.open).toBe(true)
    const summary = canvasElement.querySelector('summary')!
    await expect(boxOf(summary).height).toBe(32)
    await expect(getComputedStyle(summary).paddingLeft).toBe('16px')
    const heading = canvas.getByRole('heading', { level: 2, name: 'Community highlights' })
    await expect(getComputedStyle(heading).fontSize).toBe('14px')
    await expect(getComputedStyle(heading).lineHeight).toBe('20px')
    await expect(getComputedStyle(heading).color).toBe(
      byTheme('rgb(24, 28, 31)', 'rgb(219, 228, 233)'),
    )
    const [card] = cards(canvasElement)
    const style = getComputedStyle(card!)
    await expect(boxOf(card!).height).toBe(120)
    await expect(style.borderRadius).toBe('16px')
    await expect(style.borderTopWidth).toBe('1px')
    await expect(style.padding).toBe('8px')
    await expect(style.columnGap).toBe('12px')
    await expect(style.backgroundColor).toBe(byTheme('rgb(255, 255, 255)', 'rgb(14, 17, 19)'))
    // Cards start 4px under the heading row, and the row has 16px at each side.
    const list = canvasElement.querySelector('ul')!
    await expect(
      Math.round(card!.getBoundingClientRect().top - summary.getBoundingClientRect().bottom),
    ).toBe(4)
    await expect(
      Math.round(card!.getBoundingClientRect().left - list.getBoundingClientRect().left),
    ).toBe(16)
    const thumbnail = card!.querySelector<HTMLElement>('img')!.parentElement!
    await expect(boxOf(thumbnail)).toEqual({ width: 120, height: 102 })
    await expect(getComputedStyle(thumbnail).borderRadius).toBe('12px')
    const title = canvas.getByRole('heading', { level: 3 })
    await expect(getComputedStyle(title).fontSize).toBe('18px')
    await expect(getComputedStyle(title).lineHeight).toBe('24px')
    await expect(getComputedStyle(title).fontWeight).toBe('600')
    await expect(canvas.getByText('179 votes', { exact: false }).textContent).toContain('179 votes')
    await expect(card!.textContent).toContain('24 comments')
    const name = canvas.getByText('react_team')
    await expect(getComputedStyle(name).fontSize).toBe('12px')
    await expect(boxOf(name.previousElementSibling!)).toEqual({ width: 24, height: 24 })
    // The block is 32px of heading, 4px, and the 120px card.
    await expect(boxOf(root).height).toBe(156)
    // The author is text inside the one link.
    await expect(canvasElement.querySelectorAll('a')).toHaveLength(1)
    await expect(canvas.getByRole('link')).toHaveAttribute('href', RELEASE.href)
    await expectApprovedLook(canvasElement, 'community-highlights-one', { forcedStates: false })
  },
})

/**
 * Two highlights share the row's width equally, so each is a wide card. Here in the 620px feed column.
 *
 * @summary two pinned posts sharing the row
 */
export const Two = meta.story({
  tags: HIDDEN,
  args: { items: ITEMS.slice(0, 2) },
  // The feed column at 1280px is 620px wide, which leaves each card's text a narrow column.
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 620 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expectPicturesLoaded(canvasElement)
    // Two lines of title and one line of counts, whatever the width: the author row never moves.
    for (const card of cards(canvasElement).filter((card) => boxOf(card).height === 120)) {
      const text = card.querySelector('h3')!.parentElement!
      await expect(boxOf(text.children[0]!).height).toBe(48)
      await expect(boxOf(text.children[1]!).height).toBe(16)
    }
    const [first, second] = cards(canvasElement)
    await expect(
      Math.abs(boxOf(first!.parentElement!).width - boxOf(second!.parentElement!).width),
    ).toBeLessThanOrEqual(1)
    await expect(
      Math.round(second!.getBoundingClientRect().left - first!.getBoundingClientRect().right),
    ).toBe(12)
    await expectApprovedLook(canvasElement, 'community-highlights-two', { forcedStates: false })
  },
})

/**
 * Four highlights are narrower than the row: each is at least 174px wide, the row scrolls and
 * snaps, and a card narrower than 260px lays its title over the picture on a dark gradient.
 *
 * @summary four pinned posts in a scrolling row
 */
export const Four = meta.story({
  args: { items: ITEMS },
  play: async ({ canvasElement }) => {
    await expectPicturesLoaded(canvasElement)
    const list = canvasElement.querySelector('ul')!
    const items = [...list.children] as HTMLElement[]
    for (const item of items) await expect(boxOf(item).width).toBeGreaterThanOrEqual(174)
    await expect(getComputedStyle(list).scrollSnapType).toContain('x')
    await expect(getComputedStyle(list).scrollbarWidth).toBe('none')
    // The page itself never scrolls sideways.
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(innerWidth)
    for (const card of cards(canvasElement)) {
      const width = boxOf(card).width
      await expect(boxOf(card).height).toBe(width >= 260 ? 120 : 160)
    }
    await expectApprovedLook(canvasElement, 'community-highlights-four', { forcedStates: false })
  },
})

/**
 * A post with no picture is a card of its own: wide, the text takes the full width; narrow, the
 * same 160px on the plain fill with the normal text color.
 *
 * @summary pinned posts without pictures
 */
export const NoThumbnails = meta.story({
  name: 'No thumbnails',
  args: { items: ITEMS.map((item) => ({ ...item, thumbnail: null })) },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('img:not([src*="avatar"])')).toBeNull()
    for (const card of cards(canvasElement)) {
      await expect(getComputedStyle(card).color).toBe(
        byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'),
      )
      await expect(getComputedStyle(card).backgroundColor).toBe(
        byTheme('rgb(255, 255, 255)', 'rgb(14, 17, 19)'),
      )
    }
    await expectApprovedLook(canvasElement, 'community-highlights-no-thumbnails', {
      forcedStates: false,
    })
  },
})

const LONG_WORD = 'Supercalifragilisticexpialidocious123456'

/**
 * The title is cut at two lines with an ellipsis, and a long unbroken word wraps inside the card
 * instead of widening it. In a wide card the author row stays inside the text box.
 *
 * @summary pinned posts with a long title and a long word in the title
 */
export const LongTitle = meta.story({
  name: 'Long title',
  args: {
    items: [
      {
        ...RELEASE,
        title:
          'Everything we know about the new compiler, the rules of hooks it relies on, and how to move a large codebase to it without breaking a single test along the way',
      },
      ITEMS[1]!,
      { ...ITEMS[2]!, id: 'e5', title: `Is ${LONG_WORD} a valid package name` },
    ],
  },
  play: async ({ canvas, canvasElement }) => {
    await expectPicturesLoaded(canvasElement)
    const [long, , word] = cards(canvasElement)
    const title = canvas.getAllByRole('heading', { level: 3 })[0]!
    const lineHeight = parseFloat(getComputedStyle(title).lineHeight)
    await expect(boxOf(title).height).toBeLessThanOrEqual(lineHeight * 2)
    await expect(title.scrollHeight).toBeGreaterThan(title.clientHeight)
    // The long word doesn't push its card wider than the others, or past its own box.
    const widths = [...canvasElement.querySelectorAll('ul > li')].map((li) => boxOf(li).width)
    await expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1)
    await expect(word!.scrollWidth).toBeLessThanOrEqual(word!.clientWidth)
    await expect(word!.textContent).toContain(LONG_WORD)
    // In a wide card, the author row ends inside the text box's 4px padding.
    if (boxOf(long!).height === 120) {
      const text = long!.querySelector<HTMLElement>('h3')!.parentElement!
      const author = text.lastElementChild!
      await expect(boxOf(title).height).toBe(48)
      await expect(author.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        text.getBoundingClientRect().bottom - 4,
      )
      await expect(author.getBoundingClientRect().top).toBeGreaterThanOrEqual(
        title.getBoundingClientRect().bottom,
      )
    }
  },
})

/**
 * A post that is NSFW or a spoiler draws no picture, so nothing in the row shows it before the
 * reader opens the post.
 *
 * @summary pinned posts marked NSFW and spoiler, with their pictures hidden
 */
export const Hidden = meta.story({
  name: 'NSFW or spoiler hidden',
  args: {
    items: [{ ...ITEMS[0]!, nsfw: true }, { ...ITEMS[1]!, spoiler: true }, ITEMS[2]!],
  },
  play: async ({ canvasElement }) => {
    await expectPicturesLoaded(canvasElement)
    const [nsfw, spoiler, shown] = cards(canvasElement)
    await expect(nsfw!.querySelector('img:not([src*="avatar"])')).toBeNull()
    await expect(spoiler!.querySelector('img:not([src*="avatar"])')).toBeNull()
    await expect(shown!.querySelector('img:not([src*="avatar"])')).not.toBeNull()
  },
})

/**
 * A post whose score is hidden has no `votes`: the counts line shows only the comments, with no
 * dot before it.
 *
 * @summary a pinned post with a hidden score
 */
export const HiddenScore = meta.story({
  name: 'Hidden score',
  tags: HIDDEN,
  args: { items: [{ ...RELEASE, votes: undefined }] },
  play: async ({ canvas, canvasElement }) => {
    await expectPicturesLoaded(canvasElement)
    const [card] = cards(canvasElement)
    await expect(card!.textContent).toContain('24 comments')
    await expect(card!.textContent).not.toContain('vote')
    await expect(card!.textContent).not.toContain('•')
    await expect(canvas.getByRole('link')).toHaveAttribute('href', RELEASE.href)
  },
})

/**
 * The heading row folds the row of cards. It is a `<details>`, so it works without JavaScript.
 * This story shows it folded, with the chevron pointing down.
 *
 * @summary the folded row with only its heading
 */
export const Folded = meta.story({
  args: { items: ITEMS, folded: true },
  play: async ({ canvasElement }) => {
    const summary = canvasElement.querySelector('summary')!
    const details = canvasElement.querySelector('details')!
    await expect(details.open).toBe(false)
    await expect(boxOf(summary.querySelector('span')!)).toEqual({ width: 24, height: 24 })
    await expect(getComputedStyle(summary.querySelector('span')!).transform).toBe('none')
    await expect(canvasElement.querySelector('ul')).not.toBeVisible()
    await expectTapArea(summary)
    await expectApprovedLook(canvasElement, 'community-highlights-folded', { forcedStates: false })
  },
})

/** Folds the open row and opens it again. Hidden from the sidebar. */
export const FoldAndUnfold = meta.story({
  name: 'Fold and unfold',
  tags: HIDDEN,
  args: { items: ITEMS },
  play: withMoves(async ({ canvasElement, userEvent }) => {
    const summary = canvasElement.querySelector('summary')!
    const details = canvasElement.querySelector('details')!
    await expect(details.open).toBe(true)
    await interact(async () => {
      await userEvent.click(summary)
      await waitFor(() => expect(details.open).toBe(false))
      await userEvent.click(summary)
      await waitFor(() => expect(details.open).toBe(true))
    })
  }),
})

/**
 * A card with keyboard focus draws the shared 2px ring, 2px off its edge. The row scrolls, so it
 * has 4px of room above and below, and the ring is whole at the top and bottom.
 *
 * @summary a pinned post with keyboard focus
 */
export const Focused = meta.story({
  tags: HIDDEN,
  args: { items: ITEMS.slice(0, 2) },
  play: async ({ canvasElement, userEvent }) => {
    await expectPicturesLoaded(canvasElement)
    const [card] = cards(canvasElement)
    // The heading row takes the first Tab, the first card the second.
    await userEvent.tab()
    await userEvent.tab()
    await expect(document.activeElement).toBe(card)
    const style = getComputedStyle(card!)
    await expect(style.outlineStyle).toBe('solid')
    await expect(style.outlineWidth).toBe('2px')
    await expect(style.outlineOffset).toBe('2px')
    await expect(style.outlineColor).toBe(byTheme('rgb(1, 102, 141)', 'rgb(2, 185, 251)'))
    const list = canvasElement.querySelector('ul')!
    const ring = 4
    await expect(card!.getBoundingClientRect().top - ring).toBeGreaterThanOrEqual(
      list.getBoundingClientRect().top,
    )
    await expect(card!.getBoundingClientRect().bottom + ring).toBeLessThanOrEqual(
      list.getBoundingClientRect().bottom,
    )
    await expect(list.scrollHeight).toBe(list.clientHeight)
  },
})

/** An empty list draws nothing, not even the heading. */
export const Empty = meta.story({
  tags: HIDDEN,
  args: { items: [] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('details')).toBeNull()
  },
})
