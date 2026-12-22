import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PostCard } from '@/components/design/post/post-card'
import { boxOf, byTheme, expectTapArea } from '@/components/design/story/play'
import {
  CardPlayer,
  MEDIA,
  QUESTION,
  base,
  expectCardLook,
  gap,
  isWide,
  join,
  mediaProps,
  mergedStory,
  text,
  textFlair,
  type Canvas,
  type Case,
  type Check,
} from '@/components/design/story/post-card-kit'
import {
  sampleImage,
  sampleThumbnail,
  sampleThumbnailBlurred,
  sampleVideo,
} from '@/components/design/story/sample-media'
import { Button } from '@/components/design/ui/button'

/** A flat stand-in for a community emoji: plain shapes on whole pixels, so it renders the same every run. */
const PUG_EMOJI =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#d2a679"/><rect x="2" y="4" width="4" height="4" fill="#000"/><rect x="10" y="4" width="4" height="4" fill="#000"/><rect x="4" y="10" width="8" height="2" fill="#000"/></svg>',
  )

interface PillLook {
  /** The pill's background, as the browser computes it. */
  background: string
  /** The pill's text color, as the browser computes it. */
  color: string
}

/** The pill under the title, and what follows it. */
function flairBoxes(canvasElement: HTMLElement) {
  const title = canvasElement.querySelector('h2')!
  const pill = canvasElement.querySelector<HTMLElement>('p[class*="flair"]')!
  return { next: pill.nextElementSibling!, pill, title }
}

/** reddit.com's pill: 16px high, 6px side padding, 20px corners, 12px/16px 400, one line, in these colors. */
async function expectPill(canvasElement: HTMLElement, look: PillLook) {
  const { pill } = flairBoxes(canvasElement)
  const style = getComputedStyle(pill)
  await expect(boxOf(pill).height).toBe(16)
  await expect(style.paddingLeft).toBe('6px')
  await expect(style.paddingRight).toBe('6px')
  await expect(style.borderRadius).toBe('20px')
  await expect(style.fontSize).toBe('12px')
  await expect(style.lineHeight).toBe('16px')
  await expect(style.fontWeight).toBe('400')
  await expect(style.whiteSpace).toBe('nowrap')
  await expect(style.backgroundColor).toBe(look.background)
  await expect(style.color).toBe(look.color)
}

/** The pill follows the title directly, sits 0px (2px from 768px) under it, and 8px (14px) above what follows. */
async function expectFlairSpacing(canvasElement: HTMLElement) {
  const wide = isWide()
  const { next, pill, title } = flairBoxes(canvasElement)
  await expect(title.nextElementSibling).toBe(pill)
  await expect(gap(title, pill)).toBe(wide ? 2 : 0)
  await expect(gap(pill, next)).toBe(wide ? 14 : 8)
}

/** A click on the pill reaches the title's link, which covers the card. */
async function expectPillOpensPost(canvasElement: HTMLElement) {
  const { pill, title } = flairBoxes(canvasElement)
  pill.scrollIntoView({ block: 'center' })
  const { height, left, top, width } = pill.getBoundingClientRect()
  const hit = document.elementFromPoint(left + width / 2, top + height / 2)!
  await expect(hit.closest('a')).toBe(title.querySelector('a'))
}

/** Read in the play function, because the theme is known only once the story runs. */
function grayPill(): PillLook {
  return {
    background: byTheme('rgb(228, 228, 228)', 'rgb(48, 48, 48)'),
    color: byTheme('rgb(0, 0, 0)', 'rgb(255, 255, 255)'),
  }
}

const GOLD = 'rgb(183, 136, 0)'
const GOLD_DARK = 'rgb(221, 189, 55)'

/** The status icon named `name` in the header: its box, color and what a click on it reaches. */
async function expectMark(canvas: Canvas, name: string, color: string) {
  const mark = canvas.getByRole('img', { name })
  await expect(boxOf(mark)).toEqual({ width: 20, height: 12 })
  await expect(boxOf(mark.querySelector('svg')!)).toEqual({ width: 12, height: 12 })
  await expect(getComputedStyle(mark).paddingLeft).toBe('4px')
  await expect(getComputedStyle(mark).color).toBe(color)
  // A click on the mark reaches the card's link, as it does on flair.
  const rect = mark.getBoundingClientRect()
  const hit = mark.ownerDocument.elementFromPoint(
    rect.left + rect.width / 2,
    rect.top + rect.height / 2,
  )
  await expect(hit?.closest('a')?.getAttribute('href')).toBe(base.href)
  return mark
}

const meta = preview.meta({
  title: 'Organisms/Post card labels',
  component: PostCard,
  parameters: { layout: 'fullscreen' },
})

const markCases: Case[] = [
  {
    title: 'Pinned',
    props: { ...text, pinned: true },
    check: async ({ canvas, canvasElement }) => {
      const mark = await expectMark(
        canvas,
        'Stickied post',
        byTheme('rgb(0, 138, 16)', 'rgb(70, 209, 96)'),
      )
      await expect(mark.getBoundingClientRect().right).toBeLessThanOrEqual(
        canvas.getByRole('button', { name: 'More' }).getBoundingClientRect().left,
      )
      await expect(boxOf(canvasElement.querySelector('header')!).height).toBe(32)
    },
  },
  {
    title: 'Locked',
    props: { ...text, locked: true },
    check: async ({ canvas }) => {
      await expectMark(canvas, 'Locked post', byTheme(GOLD, GOLD_DARK))
      await expect(canvas.queryByText(/New comments cannot be posted/)).toBeNull()
    },
  },
  {
    title: 'Archived',
    props: { ...text, archived: true },
    check: async ({ canvas }) => {
      await expectMark(canvas, 'Archived post', byTheme(GOLD, GOLD_DARK))
    },
  },
  {
    title: 'Moderator',
    props: { ...text, distinguished: 'moderator' },
    check: async ({ canvas, canvasElement }) => {
      const mark = canvas.getByRole('img', { name: 'Post distinguished by moderator' })
      const style = getComputedStyle(mark)
      await expect(mark.textContent).toBe('MOD')
      await expect(style.color).toBe(byTheme('rgb(0, 138, 16)', 'rgb(70, 209, 96)'))
      await expect(style.fontSize).toBe('12px')
      await expect(style.fontWeight).toBe('600')
      await expect(style.textTransform).toBe('uppercase')
      await expect(style.letterSpacing).not.toBe('normal')
      await expect(boxOf(mark.querySelector('svg')!)).toEqual({ width: 12, height: 12 })
      await expect(mark.getBoundingClientRect().left).toBeGreaterThanOrEqual(
        canvasElement.querySelector('time')!.getBoundingClientRect().right,
      )
      await expectCardLook(canvasElement, 'post-card-moderator')
    },
  },
  {
    title: 'Admin',
    props: { ...text, distinguished: 'admin' },
    check: async ({ canvas, canvasElement }) => {
      const mark = canvas.getByRole('img', { name: 'Post distinguished by admin' })
      await expect(mark.textContent).toBe('ADMIN')
      await expect(getComputedStyle(mark).color).toBe(byTheme('rgb(217, 57, 0)', 'rgb(255, 69, 0)'))
      await expect(boxOf(mark.querySelector('svg')!)).toEqual({ width: 12, height: 12 })
      await expectCardLook(canvasElement, 'post-card-admin')
    },
  },
  {
    title: 'NSFW',
    props: { ...text, nsfw: true },
    check: async ({ canvas, canvasElement }) => {
      const mark = canvas.getByText('NSFW')
      const header = canvasElement.querySelector('header')!
      const title = canvas.getByRole('heading', { level: 2 })
      await expect(getComputedStyle(mark).color).toBe(
        byTheme('rgb(178, 0, 127)', 'rgb(253, 174, 218)'),
      )
      await expect(mark.parentElement!.getBoundingClientRect().height).toBe(24)
      await expect(gap(header, mark.parentElement!)).toBe(4)
      // The mark's row is 24px high and the title starts right under it.
      await expect(gap(mark.parentElement!, title)).toBe(0)
      await expect(getComputedStyle(mark).fontSize).toBe('12px')
      // The 12px mark icon, 2px before the word, in the mark's color.
      const icon = mark.querySelector('svg')!
      await expect(boxOf(icon)).toEqual({ width: 12, height: 12 })
      await expect(getComputedStyle(mark).columnGap).toBe('2px')
      await expect(getComputedStyle(icon).color).toBe(
        byTheme('rgb(178, 0, 127)', 'rgb(253, 174, 218)'),
      )
    },
  },
  {
    title: 'Spoiler',
    props: { ...text, spoiler: true },
    check: async ({ canvas, canvasElement }) => {
      const tag = canvas.getByText('Spoiler')
      await expect(canvas.queryByText('NSFW')).toBeNull()
      await expect(getComputedStyle(tag).color).toBe(
        byTheme('rgb(51, 61, 66)', 'rgb(183, 202, 212)'),
      )
      await expect(getComputedStyle(tag).fontSize).toBe('12px')
      await expect(getComputedStyle(tag).lineHeight).toBe('16px')
      await expect(boxOf(tag.querySelector('svg')!)).toEqual({ width: 12, height: 12 })
      await expect(getComputedStyle(tag).columnGap).toBe('2px')
      await expect(boxOf(tag.parentElement!).height).toBe(24)
      await expect(gap(canvasElement.querySelector('header')!, tag.parentElement!)).toBe(4)
    },
  },
  {
    title: 'NSFW and spoiler',
    props: { ...text, nsfw: true, spoiler: true },
    check: async ({ canvas, canvasElement }) => {
      const nsfw = canvas.getByText('NSFW')
      const spoiler = canvas.getByText('Spoiler')
      await expect(nsfw.parentElement).toBe(spoiler.parentElement)
      await expect(
        Math.round(spoiler.getBoundingClientRect().left - nsfw.getBoundingClientRect().right),
      ).toBe(8)
      await expect(getComputedStyle(nsfw).color).toBe(
        byTheme('rgb(178, 0, 127)', 'rgb(253, 174, 218)'),
      )
      await expect(boxOf(nsfw.parentElement!).height).toBe(24)
      await expectCardLook(canvasElement, 'post-card-nsfw-and-spoiler')
    },
  },
]

const flairCases: Case[] = [
  {
    title: 'Own color',
    props: { ...text, flair: QUESTION },
    check: async ({ canvasElement }) => {
      await expectPill(canvasElement, {
        background: 'rgb(255, 240, 125)',
        color: 'rgb(0, 0, 0)',
      })
      await expect(flairBoxes(canvasElement).pill.textContent).toBe('Question')
      await expectFlairSpacing(canvasElement)
      await expectPillOpensPost(canvasElement)
      await expectCardLook(canvasElement, 'post-card-flair-colored')
    },
  },
  {
    title: 'No color',
    props: { ...text, flair: textFlair('Discussion', null, 'light') },
    check: async ({ canvasElement }) => {
      await expectPill(canvasElement, grayPill())
      await expect(flairBoxes(canvasElement).pill.style.backgroundColor).toBe('')
      await expectFlairSpacing(canvasElement)
      await expectCardLook(canvasElement, 'post-card-flair-no-color')
    },
  },
  {
    title: 'Light text',
    props: { ...text, flair: textFlair('Plant ID', '#0079D3', 'light') },
    check: async ({ canvasElement }) => {
      await expectPill(canvasElement, {
        background: 'rgb(0, 121, 211)',
        color: 'rgb(255, 255, 255)',
      })
      await expectFlairSpacing(canvasElement)
      await expectCardLook(canvasElement, 'post-card-flair-light-text')
    },
  },
  {
    title: 'Emoji',
    props: {
      ...text,
      flair: {
        backgroundColor: null,
        parts: [
          { kind: 'emoji', name: 'pug', src: PUG_EMOJI },
          { kind: 'text', text: ' Pug owners' },
        ],
        textColor: 'light',
      },
    },
    check: async ({ canvasElement }) => {
      await expectPill(canvasElement, grayPill())
      const { pill } = flairBoxes(canvasElement)
      const emoji = pill.querySelector('img')!
      await expect(emoji.getAttribute('alt')).toBe(':pug:')
      await expect(boxOf(emoji)).toEqual({ width: 16, height: 16 })
      await expect(getComputedStyle(emoji).objectFit).toBe('contain')
      const inner = emoji.getBoundingClientRect()
      const outer = pill.getBoundingClientRect()
      await expect(inner.top).toBeGreaterThanOrEqual(outer.top)
      await expect(inner.bottom).toBeLessThanOrEqual(outer.bottom)
      await expect(inner.left).toBeGreaterThanOrEqual(outer.left)
      await expect(inner.right).toBeLessThanOrEqual(outer.right)
      await expect(boxOf(pill).height).toBe(16)
      await expectFlairSpacing(canvasElement)
      await expectCardLook(canvasElement, 'post-card-flair-emoji')
    },
  },
  {
    title: 'Long text',
    width: 'narrow',
    props: {
      ...text,
      flair: textFlair(
        'Identification help needed for a houseplant that is not in any of the usual guides',
        '#FFF07D',
        'dark',
      ),
    },
    check: async ({ canvasElement }) => {
      const card = canvasElement.querySelector('article')!
      const { pill } = flairBoxes(canvasElement)
      await expect(getComputedStyle(pill).textOverflow).toBe('ellipsis')
      await expect(getComputedStyle(pill).overflow).toBe('hidden')
      await expect(pill.scrollWidth).toBeGreaterThan(pill.clientWidth)
      await expect(boxOf(pill).height).toBe(16)
      await expect(pill.textContent).toContain('not in any of the usual guides')
      await expect(Math.round(pill.getBoundingClientRect().right)).toBeLessThanOrEqual(
        card.getBoundingClientRect().right - 16,
      )
      await expectFlairSpacing(canvasElement)
      await expectCardLook(canvasElement, 'post-card-flair-long')
    },
  },
  {
    title: 'Image post',
    props: { ...mediaProps('image'), flair: QUESTION, image: sampleImage('4-3'), kind: 'image' },
    check: async ({ canvasElement }) => {
      await expectPill(canvasElement, {
        background: 'rgb(255, 240, 125)',
        color: 'rgb(0, 0, 0)',
      })
      await expect(flairBoxes(canvasElement).next.className).toContain('media')
      await expectFlairSpacing(canvasElement)
      await expectPillOpensPost(canvasElement)
      await expectCardLook(canvasElement, 'post-card-flair-image')
    },
  },
  {
    title: 'Link post',
    props: {
      flair: QUESTION,
      kind: 'link',
      thumbnail: sampleThumbnail(1),
      thumbnailBlurred: sampleThumbnailBlurred(1),
      title: 'A field guide to choosing a first dog and what to ask a breeder',
      url: 'https://example.com/guides/first-dog/choosing-a-breeder',
    },
    check: async ({ canvasElement }) => {
      await expectPill(canvasElement, {
        background: 'rgb(255, 240, 125)',
        color: 'rgb(0, 0, 0)',
      })
      await expect(flairBoxes(canvasElement).next.className).toContain('url')
      await expectFlairSpacing(canvasElement)
      await expectPillOpensPost(canvasElement)
      await expectCardLook(canvasElement, 'post-card-flair-link')
    },
  },
  {
    title: 'Video post',
    props: {
      ...mediaProps('video'),
      flair: QUESTION,
      kind: 'video',
      video: {
        ...sampleVideo('16-9'),
        player: <CardPlayer label={MEDIA.video.title} ratio="16-9" />,
      },
    },
    check: async ({ canvasElement }) => {
      await expectPill(canvasElement, {
        background: 'rgb(255, 240, 125)',
        color: 'rgb(0, 0, 0)',
      })
      await expect(flairBoxes(canvasElement).next.className).toContain('media')
      await expectFlairSpacing(canvasElement)
    },
  },
  {
    title: 'NSFW post',
    props: {
      ...mediaProps('image'),
      flair: QUESTION,
      gate: true,
      image: sampleImage('4-3'),
      kind: 'image',
      nsfw: true,
    },
    check: async ({ canvas, canvasElement }) => {
      await expectPill(canvasElement, {
        background: 'rgb(255, 240, 125)',
        color: 'rgb(0, 0, 0)',
      })
      await expect(canvasElement.querySelector('details')!.open).toBe(false)
      await expect(canvas.getByText('View NSFW content')).toBeVisible()
      await expectFlairSpacing(canvasElement)
      await expectPillOpensPost(canvasElement)
      await expectCardLook(canvasElement, 'post-card-flair-nsfw')
    },
  },
]

const checkJoin: Check = async ({ canvas, canvasElement }) => {
  const button = canvas.getByRole('button', { name: 'Join' })
  const more = canvas.getByRole('button', { name: 'More' })
  const card = canvasElement.querySelector('article')!
  const time = canvasElement.querySelector('time')!
  const style = getComputedStyle(button)
  await expect(canvas.getAllByText('Join')).toHaveLength(1)
  await expect(boxOf(button).height).toBe(24)
  await expect(boxOf(canvasElement.querySelector('header')!).height).toBe(32)
  await expect(boxOf(more)).toEqual({ width: 32, height: 32 })
  await expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(
    more.getBoundingClientRect().left,
  )
  // The icon, not the 32px button, sits on the content edge (16px in from the card's edge).
  const icon = more.querySelector('svg')!.getBoundingClientRect()
  await expect(Math.round(card.getBoundingClientRect().right - icon.right)).toBe(16)
  if (isWide()) {
    await expect(style.paddingLeft).toBe('11px')
    await expect(style.paddingRight).toBe('11px')
    await expect(Math.abs(button.getBoundingClientRect().width - 49.5)).toBeLessThanOrEqual(2)
    await expect(style.backgroundColor).toBe(byTheme('rgb(0, 0, 0)', 'rgb(238, 241, 243)'))
    await expect(style.color).toBe(byTheme('rgb(255, 255, 255)', 'rgb(0, 0, 0)'))
  } else {
    // On a phone it is plain blue text after the time and a dot: "3 hr. ago · Join".
    await expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expect(style.color).toBe(byTheme('rgb(17, 91, 202)', 'rgb(100, 142, 252)'))
    await expect(style.fontWeight).toBe('700')
    await expect(style.fontSize).toBe('12px')
    const dot = button.previousElementSibling!
    await expect(dot.textContent).toBe('•')
    await expect(dot).toHaveAttribute('aria-hidden', 'true')
    await expect(time.getBoundingClientRect().right).toBeLessThan(dot.getBoundingClientRect().left)
    await expect(dot.getBoundingClientRect().right).toBeLessThan(
      button.getBoundingClientRect().left,
    )
    await expect(
      Math.abs(dot.getBoundingClientRect().left - time.getBoundingClientRect().right),
    ).toBeLessThanOrEqual(10)
    await expect(
      Math.abs(button.getBoundingClientRect().left - dot.getBoundingClientRect().right),
    ).toBeLessThanOrEqual(10)
  }
  await expectTapArea(button)
  await expectTapArea(more)
}

/**
 * Add `pinned` for the stickied icon: 12px, in moderator green, in the header's right group left of
 * "...". It is named "Stickied post" for screen readers, and a click on it opens the post. `locked`
 * adds the lock icon in gold (the notice that comments are closed belongs on the post page, so the
 * card doesn't draw it), and `archived` the archive icon in the same gold.
 * `distinguished="moderator"` adds a shield and MOD after the time: 12px, semibold, uppercase, in
 * moderator green, shrinking to the icon next to Join or a status icon on a narrow card, and
 * `distinguished="admin"` the admin mark and ADMIN, in orange-red. `nsfw` adds the NSFW mark: its
 * own 24px row between the header and the title. `spoiler` adds the Spoiler tag in the same row; on
 * its own it is the tag only, and with `gate` the post's media or text is covered. With both, the
 * tags share one row: NSFW first, then Spoiler 8px after it.
 *
 * @summary the status marks and the NSFW and Spoiler tags in the header
 */
export const Marks = meta.story({
  name: 'Marks',
  ...mergedStory(markCases),
})

/**
 * A flair with its own color and dark text, as a pill under the title: the color is the same in
 * both themes. With no color it is gray, with black text in light and white in dark. On a dark
 * color it has white text. A community emoji is 16px square, inside the 16px pill. A long flair in
 * the 360px column stays on one line, cut with an ellipsis by the style, and the full text stays in
 * the page. On an image post the pill sits between the title and the picture; on a link post under
 * the title and above the address, inside the text column; on a video post under the title; on an
 * NSFW post behind the gate after the NSFW mark and the title, above the cover.
 *
 * @summary flair pills in every color and on image, link, video and NSFW posts
 */
export const Flair = meta.story({
  name: 'Flair',
  ...mergedStory(flairCases),
})

const checkJoined: Check = async ({ canvas }) => {
  const button = canvas.getByRole('button', { name: 'Joined' })
  const style = getComputedStyle(button)
  await expect(canvas.getAllByText('Joined')).toHaveLength(1)
  await expect(boxOf(button).height).toBe(24)
  if (isWide()) {
    await expect(style.backgroundColor).toBe(byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'))
    await expect(style.color).toBe(byTheme('rgb(0, 0, 0)', 'rgb(255, 255, 255)'))
  } else {
    await expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expect(style.color).toBe(byTheme('rgb(17, 91, 202)', 'rgb(100, 142, 252)'))
  }
  await expectTapArea(button)
}

const joinCases: Case[] = [
  { title: 'Join', props: { ...text, join }, check: checkJoin },
  {
    title: 'Joined',
    props: {
      ...text,
      join: (
        <Button size="xs" variant="secondary">
          Joined
        </Button>
      ),
    },
    check: checkJoined,
  },
]

/**
 * The Join button shows only for a community the reader hasn't joined. It sits left of "...". The
 * two sit at the right of the header, and the "..." icon lines up with the content's right edge.
 * A joined community, if the card shows it, has the same box, in the gray button on 768px and up.
 * Under 768px both are plain blue text after the time and a dot.
 *
 * @summary the Join and Joined buttons in the header
 */
export const Join = meta.story({
  name: 'Join and joined',
  ...mergedStory(joinCases),
})

/**
 * A flair with an address is a link of its own, above the card's link, so a press on it goes to
 * the community's posts with that flair and not to the post.
 *
 * @summary the flair as a link to posts with the same flair
 */
export const FlairLink = meta.story({
  name: 'Flair link',
  render: () => (
    <PostCard
      {...base}
      {...text}
      flair={{ ...QUESTION, href: '/r/plants?f=flair_name%3A%22Question%22' }}
    />
  ),
  play: async ({ canvas, canvasElement }) => {
    const pill = canvas.getByRole('link', { name: 'Question' })
    await expect(pill).toHaveAttribute('href', '/r/plants?f=flair_name%3A%22Question%22')
    await expect(boxOf(pill).height).toBe(16)
    await expect(getComputedStyle(pill).textDecorationLine).toBe('none')
    await expect(canvasElement.querySelector('a a')).toBeNull()
    const box = pill.getBoundingClientRect()
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)!
    await expect(hit.closest('a')).toBe(pill)
  },
})
