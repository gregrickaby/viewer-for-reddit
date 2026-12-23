import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PostCard } from '@/components/design/post/post-card'
import { boxOf } from '@/components/design/story/play'
import {
  CardPlayer,
  LONG_TITLE,
  MEDIA,
  PREVIEW,
  QUESTION,
  base,
  cardGallery,
  inColumn,
  mediaProps,
  playCheck,
  text,
  type Canvas,
  type Check,
} from '@/components/design/story/post-card-kit'
import {
  sampleAvatar,
  sampleImage,
  sampleThumbnail,
  sampleThumbnailBlurred,
} from '@/components/design/story/sample-media'
import { Action } from '@/components/design/ui/action'
import { BackLink } from '@/components/design/ui/back-link'
import thread from '@/components/thread/thread.module.css'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Organisms/Post card on its own page',
  component: PostCard,
  parameters: { layout: 'fullscreen' },
})

const AUTHOR = { href: '/user/fernfan', name: 'fernfan', src: sampleAvatar(2) }

const post = { ...base, author: AUTHOR, layout: 'post' as const }

const CROSSPOST = {
  comments: '3 comments',
  community: { href: '/r/DogTraining', name: 'DogTraining' },
  dateTime: '2026-12-15T09:00:00.000Z',
  href: '/r/DogTraining/comments/xyz789/our_pug_learned_to_open_the_back_door',
  time: '3 hr. ago',
  title: base.title,
  upvotes: '101 upvotes',
}

/** The post page's card: the title is the page's h1, not a link, and the author is named under the community as plain `u/name`. */
async function expectPostPage(canvas: Canvas, canvasElement: HTMLElement, title: string) {
  const heading = canvas.getByRole('heading', { level: 1, name: title })
  await expect(heading.tagName).toBe('H1')
  await expect(heading.querySelector('a')).toBeNull()
  await expect(heading.closest('a')).toBeNull()
  const authorLink = canvas.getByRole('link', { name: 'u/fernfan' })
  await expect(authorLink).toBeVisible()
  await expect(authorLink.querySelector('img, svg')).toBeNull()
  const card = canvasElement.querySelector('article')!
  await expect(card.getAttribute('data-layout')).toBe('post')
  await expect(card.getAttribute('aria-labelledby')).toBe(heading.id)
}

function postCheck(extra?: Check): Check {
  return async (context) => {
    await expectPostPage(context.canvas, context.canvasElement, context.postTitle)
    if (extra) await extra(context)
  }
}

/** The whole text shows, with no clamp and no hidden overflow. */
const checkFullText: Check = async ({ canvasElement }) => {
  const preview = canvasElement.querySelector<HTMLElement>('p[class*="preview"]')!
  const clampHeight = 6 * 20
  await expect(preview.textContent).toBe(PREVIEW)
  await expect(boxOf(preview).height).toBeGreaterThan(clampHeight)
  await expect(preview.scrollHeight).toBeLessThanOrEqual(preview.clientHeight + 1)
}

/**
 * The post on its own page: an h1 title with no link, the community and author in the header, and
 * the whole text above the action row.
 *
 * @summary a text post on its own page, in full
 */
export const Text = meta.story({
  name: 'Text post',
  args: { ...post, ...text },
  decorators: [inColumn],
  play: playCheck(postCheck(checkFullText)),
})

/**
 * A text post whose formatted text comes in the `body` slot: it sits under the title, above the
 * action row, and the card draws no plain preview.
 *
 * @summary a post page with its formatted text in the body slot
 */
export const Body = meta.story({
  name: 'Body',
  tags: HIDDEN,
  args: {
    ...post,
    body: (
      <p data-testid="post-body">
        Our pug learned to open the back door. Here is how we got it to stop.
      </p>
    ),
    kind: 'text',
  },
  decorators: [inColumn],
  play: async ({ canvas, canvasElement }) => {
    const body = canvas.getByTestId('post-body')
    const card = canvasElement.querySelector('article')!
    const footer = card.querySelector('footer')!
    const heading = canvas.getByRole('heading', { level: 1 })
    await expect(
      heading.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    await expect(
      body.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  },
})

/**
 * A post with no text takes its Translate control in the `translate` slot: under the content and
 * above the action row. A spoiler with no text has no cover to open first.
 *
 * @summary Translate on a post page with no text
 */
export const TranslateNoText = meta.story({
  name: 'Translate, no text',
  args: {
    ...post,
    gate: true,
    kind: 'text',
    spoiler: true,
    translate: (
      <div className={thread.translate}>
        <Action label="Translate" place="comment" />
      </div>
    ),
  },
  decorators: [inColumn],
  play: async ({ canvas, canvasElement }) => {
    const button = canvas.getByRole('button', { name: 'Translate' })
    await expect(button).toBeVisible()
    await expect(canvasElement.querySelector('details')).toBeNull()
    const footer = canvasElement.querySelector('article footer')!
    await expect(
      button.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  },
})

/**
 * An image post on its own page: the picture stays inset within the card and keeps its shape.
 *
 * @summary an image post on its own page
 */
export const Image = meta.story({
  name: 'Image',
  tags: HIDDEN,
  args: { ...post, ...mediaProps('image'), image: sampleImage('4-3'), kind: 'image' },
  decorators: [inColumn],
  play: playCheck(postCheck()),
})

/**
 * A gallery post on its own page, with its arrows and captions above the card.
 *
 * @summary a gallery post on its own page
 */
export const Gallery = meta.story({
  name: 'Gallery',
  tags: HIDDEN,
  args: {
    ...post,
    ...mediaProps('gallery'),
    gallery: cardGallery(base.href),
    kind: 'gallery',
  },
  decorators: [inColumn],
  play: playCheck(postCheck()),
})

/**
 * A video post on its own page, resting on its poster before the first play.
 *
 * @summary a video post on its own page
 */
export const Video = meta.story({
  name: 'Video',
  tags: HIDDEN,
  args: {
    ...post,
    ...mediaProps('video'),
    kind: 'video',
    video: {
      height: 9,
      player: <CardPlayer label={MEDIA.video.title} ratio="16-9" />,
      width: 16,
    },
  },
  decorators: [inColumn],
  play: playCheck(postCheck()),
})

/**
 * A link post on its own page: the title above the address, with the thumbnail at the right.
 *
 * @summary a link post on its own page
 */
export const Link = meta.story({
  name: 'Link',
  tags: HIDDEN,
  args: {
    ...post,
    kind: 'link',
    thumbnail: sampleThumbnail(1),
    thumbnailBlurred: sampleThumbnailBlurred(1),
    title: 'A field guide to choosing a first dog and what to ask a breeder',
    url: 'https://example.com/guides/first-dog/choosing-a-breeder',
  },
  decorators: [inColumn],
  play: playCheck(postCheck()),
})

/**
 * A flair right under a long title on the post page.
 *
 * @summary a post page card with a flair below a long title
 */
export const FlairWithLongTitle = meta.story({
  name: 'Flair with a long title',
  tags: HIDDEN,
  args: { ...post, ...text, flair: QUESTION, title: LONG_TITLE },
  decorators: [inColumn],
  play: playCheck(postCheck()),
})

/**
 * The header as the app draws it: back, the community's picture, then two lines of names with
 * the author's flair after their name.
 *
 * @summary a post page header with a back link and the author's flair
 */
export const BackAndAuthorFlair = meta.story({
  name: 'Back and author flair',
  args: {
    ...post,
    ...text,
    author: {
      ...AUTHOR,
      flair: {
        backgroundColor: null,
        parts: [{ kind: 'text', text: 'Gardener' }],
        textColor: 'dark',
      },
    },
    back: <BackLink href="/r/PugLife" label="r/PugLife" />,
    flair: QUESTION,
  },
  decorators: [inColumn],
  play: playCheck(
    postCheck(async ({ canvas, canvasElement }) => {
      const rect = (element: Element) => element.getBoundingClientRect()
      const back = rect(canvas.getByRole('link', { name: 'Back to r/PugLife' }))
      const icon = rect(canvasElement.querySelector('[data-post-icon]')!)
      const names = rect(canvasElement.querySelector('[data-post-names]')!)
      const heading = canvas.getByRole('heading', { level: 1 })
      const title = rect(heading)
      const pill = rect(canvasElement.querySelector('article > [data-flair]')!)
      await expect(Math.round(names.height)).toBe(32)
      await expect(Math.round(icon.x - back.x - back.width)).toBe(8)
      await expect(Math.round(names.x - icon.x - icon.width)).toBe(8)
      await expect(Math.abs(back.y - icon.y)).toBeLessThan(1)
      await expect(Math.abs(names.y - icon.y)).toBeLessThan(1)
      await expect(Math.round(pill.y - title.y - title.height)).toBe(16)
      // Left of the column from 1472px; inside it below that.
      const first = matchMedia('(width >= 1472px)').matches ? icon : back
      await expect(Math.round(first.x)).toBe(Math.round(title.x))
    }),
  ),
})

/**
 * An NSFW post on its own page, its picture behind the closed blur.
 *
 * @summary a post page card with the NSFW cover closed
 */
export const NsfwCover = meta.story({
  name: 'NSFW cover',
  tags: HIDDEN,
  args: {
    ...post,
    ...mediaProps('image'),
    gate: true,
    image: sampleImage('4-3'),
    kind: 'image',
    nsfw: true,
  },
  decorators: [inColumn],
  play: playCheck(postCheck()),
})

/**
 * A spoiler post on its own page, its picture behind the closed spoiler cover.
 *
 * @summary a post page card with the spoiler cover closed
 */
export const SpoilerCover = meta.story({
  name: 'Spoiler cover',
  tags: HIDDEN,
  args: {
    ...post,
    ...mediaProps('image'),
    gate: true,
    image: sampleImage('4-3'),
    kind: 'image',
    spoiler: true,
  },
  decorators: [inColumn],
  play: playCheck(postCheck()),
})

/**
 * A removed post on its own page: the notice sits in place of the text.
 *
 * @summary a post page card for a removed post
 */
export const Removed = meta.story({
  name: 'Removed',
  tags: HIDDEN,
  args: { ...post, ...text, removal: 'removed' },
  decorators: [inColumn],
  play: playCheck(postCheck()),
})

/**
 * A crosspost on its own page: the shared post's title is the h1, with the original in its box.
 *
 * @summary a post page card showing a crosspost
 */
export const Crosspost = meta.story({
  name: 'Crosspost',
  tags: HIDDEN,
  args: { ...post, ...text, crosspost: CROSSPOST },
  decorators: [inColumn],
  play: playCheck(postCheck()),
})

/**
 * A locked and archived post on its own page, with both status icons in the header.
 *
 * @summary a post page card marked locked and archived
 */
export const LockedAndArchived = meta.story({
  name: 'Locked and archived',
  tags: HIDDEN,
  args: { ...post, ...text, archived: true, locked: true },
  decorators: [inColumn],
  play: playCheck(postCheck()),
})
