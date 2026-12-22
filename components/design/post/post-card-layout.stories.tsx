import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PostCard } from '@/components/design/post/post-card'
import { VotePost } from '@/components/design/post/vote'
import { boxOf, byTheme, interact } from '@/components/design/story/play'
import columns from '@/components/design/story/post-card-column.module.css'
import {
  COMMUNITIES,
  CardPlayer,
  LONG_TITLE,
  PREVIEW,
  base,
  expectCardLook,
  expectShape,
  isWide,
  moreFor,
  join,
  mergedStory,
  playCases,
  recordClicks,
  slots,
  text,
  type Canvas,
  type Case,
} from '@/components/design/story/post-card-kit'
import { remountStory } from '@/components/design/story/remount'
import {
  sampleAvatar,
  sampleImage,
  sampleThumbnail,
  RATIOS,
} from '@/components/design/story/sample-media'

/**
 * Checks the crowded header: community, dot, time, mark, status icons, Join and "..." sit in one
 * row, left to right, with no box over another, and nothing but the "..." passes the card's
 * 16px padding.
 */
async function expectCrowdedHeaderFits(canvas: Canvas, canvasElement: HTMLElement, width: number) {
  const card = canvasElement.querySelector('article')!
  await expect(boxOf(card).width).toBe(width)
  const header = card.querySelector('header')!
  const link = canvas.getByRole('link', { name: /^r\/PugLife/ })
  const boxes = [
    link.querySelector('img')!,
    link.querySelector(':scope > span:last-child')!,
    header.querySelector('[aria-hidden="true"]')!,
    card.querySelector('time')!,
    canvas.getByRole('img', { name: 'Post distinguished by admin' }),
    // Under 768px Join sits after the time and the mark, and the dot that sets it apart comes first.
    ...(isWide()
      ? []
      : [
          canvas.getByRole('button', { name: 'Join' }).previousElementSibling!,
          canvas.getByRole('button', { name: 'Join' }),
        ]),
    ...['Stickied post', 'Locked post', 'Archived post'].map((name) =>
      canvas.getByRole('img', { name }),
    ),
    ...(isWide() ? [canvas.getByRole('button', { name: 'Join' })] : []),
    canvas.getByRole('button', { name: 'More' }).querySelector('svg')!,
  ].map((el) => el.getBoundingClientRect())
  const cardRect = card.getBoundingClientRect()
  const center = (rect: DOMRect) => rect.top + rect.height / 2
  for (const [index, rect] of boxes.entries()) {
    if (index > 0) await expect(boxes[index - 1]!.right).toBeLessThanOrEqual(rect.left + 0.5)
    await expect(rect.right).toBeLessThanOrEqual(cardRect.right - 16 + 0.5)
    await expect(Math.abs(center(rect) - center(boxes[0]!))).toBeLessThanOrEqual(1)
  }
  await expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth)
  await expect(boxOf(header).height).toBe(32)
}

const meta = preview.meta({
  title: 'Organisms/Post card layout',
  component: PostCard,
  parameters: { layout: 'fullscreen' },
})

const narrowCases: Case[] = [
  {
    title: 'Save label with room to spare',
    props: text,
    check: async ({ canvas, canvasElement }) => {
      const footer = canvasElement.querySelector('footer')!
      await expect(getComputedStyle(canvas.getByText('Save')).display).not.toBe('none')
      await expect(footer.scrollWidth).toBeLessThanOrEqual(footer.clientWidth)
      const items = [...footer.children].map((child) => child.getBoundingClientRect())
      await expect(new Set(items.map((item) => Math.round(item.top))).size).toBe(1)
    },
  },
  {
    title: 'Action row at 360px',
    width: 'narrow',
    props: {
      ...text,
      commentCount: '9.9K',
      commentLabel: '9.9K comments',
      vote: <VotePost count="9.9K" score={9904} vote="none" />,
    },
    check: async ({ canvas, canvasElement }) => {
      const card = canvasElement.querySelector('article')!
      await expect(boxOf(card).width).toBe(360)
      const footer = card.querySelector('footer')!
      await expect(footer.scrollWidth).toBeLessThanOrEqual(footer.clientWidth)
      const items = [...footer.children].map((child) => child.getBoundingClientRect())
      await expect(items).toHaveLength(4)
      // One row: every item has the same top, and the last one ends inside the 16px padding, to the
      // nearest pixel because text widths vary by device font.
      await expect(new Set(items.map((item) => Math.round(item.top))).size).toBe(1)
      await expect(Math.round(items.at(-1)!.right)).toBeLessThanOrEqual(
        card.getBoundingClientRect().right - 16,
      )
      // 12px between the items.
      for (let i = 1; i < items.length; i++) {
        await expect(Math.round(items[i]!.left - items[i - 1]!.right)).toBe(12)
      }
      await expect(getComputedStyle(canvas.getByText('Save')).display).toBe('none')
      await expect(canvas.getByRole('button', { name: 'Save' })).toBeVisible()
      await expect(getComputedStyle(canvas.getByText('Share')).display).not.toBe('none')
    },
  },
  {
    title: 'Action row at 320px',
    width: 'narrowest',
    props: {
      ...text,
      commentCount: '9.9K',
      commentLabel: '9.9K comments',
      vote: <VotePost count="9.9K" score={9904} vote="none" />,
    },
    check: async ({ canvas, canvasElement }) => {
      const card = canvasElement.querySelector('article')!
      await expect(boxOf(card).width).toBe(320)
      const footer = card.querySelector('footer')!
      await expect(footer.scrollWidth).toBeLessThanOrEqual(footer.clientWidth)
      const items = [...footer.children].map((child) => child.getBoundingClientRect())
      await expect(items).toHaveLength(4)
      await expect(new Set(items.map((item) => Math.round(item.top))).size).toBe(1)
      // The last item ends inside the 16px padding, so it never reaches the card's edge.
      await expect(Math.round(items.at(-1)!.right)).toBeLessThanOrEqual(
        card.getBoundingClientRect().right - 16,
      )
      // Save and Share keep their names with the labels hidden.
      await expect(getComputedStyle(canvas.getByText('Save')).display).toBe('none')
      await expect(getComputedStyle(canvas.getByText('Share')).display).toBe('none')
      await expect(canvas.getByRole('button', { name: 'Share' })).toBeVisible()
    },
  },
  ...[
    ['320px', 'narrowest', 320],
    ['360px', 'narrow', 360],
  ].map(([label, width, size]): Case => ({
    title: `Action row with long counts at ${label}`,
    width: width as 'narrow' | 'narrowest',
    props: {
      ...text,
      commentCount: '999.5K',
      commentLabel: '999.5K comments',
      vote: <VotePost count="123.5K" score={123456} vote="none" />,
    },
    check: async ({ canvasElement }) => {
      const card = canvasElement.querySelector('article')!
      await expect(boxOf(card).width).toBe(size)
      const footer = card.querySelector('footer')!
      const items = [...footer.children].map((child) => child.getBoundingClientRect())
      await expect(new Set(items.map((item) => Math.round(item.top))).size).toBe(1)
      // Five and six characters of count close the gaps and drop the labels, and the row still ends inside the padding.
      await expect(Math.round(items.at(-1)!.right)).toBeLessThanOrEqual(
        card.getBoundingClientRect().right - 16,
      )
      // Nothing makes the row scroll. On a touch screen the last button's 44px tap area reaches
      // up to 4px past its edge (see `action.module.css`), into the card's padding, so the
      // scroll width may exceed the row by that much and no more.
      const last = footer.lastElementChild!
      const button = last.querySelector('button') ?? last
      const reach = matchMedia('(pointer: coarse)').matches
        ? Math.min(4, Math.max(0, (44 - button.getBoundingClientRect().width) / 2))
        : 0
      await expect(footer.scrollWidth).toBeLessThanOrEqual(Math.ceil(footer.clientWidth + reach))
    },
  })),
  {
    title: 'Marks and Join at 360px',
    width: 'narrow',
    props: { ...text, archived: true, distinguished: 'admin', join, locked: true, pinned: true },
    check: async ({ canvas, canvasElement }) => {
      await expectCrowdedHeaderFits(canvas, canvasElement, 360)
      // Next to Join and the icons, the mark is its icon alone, and keeps its name.
      const mark = canvas.getByRole('img', { name: 'Post distinguished by admin' })
      await expect(mark.getBoundingClientRect().width).toBe(12)
      await expect(canvas.getByRole('link', { name: /^r\/PugLife/ }).clientWidth).toBeGreaterThan(
        40,
      )
      await expectCardLook(canvasElement, 'post-card-all-marks-360')
    },
  },
  {
    title: 'Marks and Join at 320px',
    width: 'narrowest',
    props: { ...text, archived: true, distinguished: 'admin', join, locked: true, pinned: true },
    check: async ({ canvas, canvasElement }) => {
      await expectCrowdedHeaderFits(canvas, canvasElement, 320)
    },
  },
]

const longCases: Case[] = [
  {
    title: 'Long title',
    props: { ...text, title: LONG_TITLE },
    check: async ({ canvas, canvasElement }) => {
      const title = canvas.getByRole('heading', { level: 2 })
      const lineHeight = isWide() ? 24 : 20
      await expect(boxOf(title).height).toBeGreaterThan(lineHeight * 2)
      await expect(boxOf(title).height % lineHeight).toBe(0)
      const card = canvasElement.querySelector('article')!
      await expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth)
    },
  },
  {
    title: 'Long community name',
    props: {
      ...text,
      community: {
        href: '/r/PugsAndOtherSnortyDogBreedsForBeginnersAndExpertsWhoLoveBlankets',
        name: 'PugsAndOtherSnortyDogBreedsForBeginnersAndExpertsWhoLoveBlankets',
        src: sampleAvatar(1),
      },
      join,
    },
    check: async ({ canvas, canvasElement }) => {
      const card = canvasElement.querySelector('article')!
      const link = canvas.getByRole('link', { name: /^r\/PugsAndOther/ })
      const time = canvasElement.querySelector('time')!
      const more = canvas.getByRole('button', { name: 'More' })
      await expect(boxOf(link.querySelector('img')!).width).toBe(24)
      await expect(link.scrollWidth).toBeGreaterThan(link.clientWidth - 1)
      await expect(link.getBoundingClientRect().right).toBeLessThanOrEqual(
        time.getBoundingClientRect().left,
      )
      await expect(time.getBoundingClientRect().right).toBeLessThanOrEqual(
        canvas.getByRole('button', { name: 'Join' }).getBoundingClientRect().left,
      )
      await expect(more.getBoundingClientRect().right).toBeLessThanOrEqual(
        card.getBoundingClientRect().right,
      )
      await expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth)
      await expect(boxOf(canvasElement.querySelector('header')!).height).toBe(32)
    },
  },
  {
    title: 'Long name, mod mark, status icon and Join at 320px',
    width: 'narrowest',
    props: {
      ...text,
      community: {
        href: '/r/PugsAndOtherSnortyDogBreedsForBeginnersAndExpertsWhoLoveBlankets',
        name: 'PugsAndOtherSnortyDogBreedsForBeginnersAndExpertsWhoLoveBlankets',
        src: sampleAvatar(1),
      },
      distinguished: 'moderator',
      join,
      pinned: true,
    },
    check: async ({ canvas, canvasElement }) => {
      const card = canvasElement.querySelector('article')!
      const cardRect = card.getBoundingClientRect()
      const link = canvas.getByRole('link', { name: /^r\/PugsAndOther/ })
      const button = canvas.getByRole('button', { name: 'Join' })
      const more = canvas.getByRole('button', { name: 'More' })
      await expect(boxOf(card).width).toBe(320)
      await expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth)
      await expect(boxOf(canvasElement.querySelector('header')!).height).toBe(32)
      await expect(boxOf(link.querySelector('img')!).width).toBe(24)
      // The name gives way: it is cut with an ellipsis, and everything after it stays whole.
      const name = link.querySelector(':scope > span:last-child')!
      await expect(name.scrollWidth).toBeGreaterThan(name.clientWidth)
      await expect(name.clientWidth).toBeGreaterThan(24)
      const pinned = canvas.getByRole('img', { name: 'Stickied post' })
      const after = [
        canvasElement.querySelector('time')!,
        canvas.getByRole('img', { name: 'Post distinguished by moderator' }),
        // Join follows the time and the mark under 768px, and the status icons from 768px.
        ...(isWide() ? [pinned, button] : [button, pinned]),
        more,
      ].map((el) => el.getBoundingClientRect())
      await expect(link.getBoundingClientRect().right).toBeLessThanOrEqual(after[0]!.left)
      for (const [index, rect] of after.entries()) {
        if (index > 0) await expect(after[index - 1]!.right).toBeLessThanOrEqual(rect.left + 0.5)
        await expect(rect.right).toBeLessThanOrEqual(cardRect.right + 0.5)
      }
    },
  },
]

/** The community each sample's subject belongs to. */
const SUBJECT_COMMUNITY: Record<string, keyof typeof COMMUNITIES> = {
  'Pug in a blanket': 'PugLife',
  'Orange jellyfish': 'Aquariums',
  'Black puppy': 'DogTraining',
  'Fjord from a cliff': 'FjordViews',
  'Frozen waterfall': 'WinterWaterfalls',
  'Bumblebee on flowers': 'Bumblebees',
}

function shapeCases(): Case[] {
  return (['image', 'video'] as const).flatMap((kind) =>
    RATIOS.map((ratio): Case => {
      const subject = kind === 'image' ? ratio.subject : ratio.video
      const community = COMMUNITIES[SUBJECT_COMMUNITY[subject]!]
      const title = `${subject}, ${ratio.label}`
      const common = {
        community,
        href: `/r/PugLife/comments/ratio${kind}${ratio.key}/${ratio.key}`,
        postId: `ratio${kind}${ratio.key}`,
        title,
      }
      const first = kind === 'video' && ratio.key === RATIOS[0]!.key
      return {
        title: `${kind === 'image' ? 'Image' : 'Video'} ${ratio.label}`,
        remount: first,
        props:
          kind === 'image'
            ? { ...common, image: sampleImage(ratio.key), kind: 'image' }
            : {
                ...common,
                kind: 'video',
                video: {
                  height: ratio.height,
                  player: <CardPlayer label={title} ratio={ratio.key} />,
                  width: ratio.width,
                },
              },
        check: async ({ canvasElement, userEvent }) => {
          await expectShape(canvasElement, kind, ratio.key)
          if (first) {
            await interact(async () => {
              // The player is above the card's link: pressing it plays the video and never opens the post.
              const reached = recordClicks(canvasElement)
              const video = canvasElement.querySelector('video')!
              await userEvent.click(video)
              await expect(reached.filter((entry) => entry.startsWith('link:'))).toEqual([])
              video.pause()
              // The story rests on the poster, before the first play.
              remountStory()
              await waitFor(() =>
                expect(canvasElement.querySelector('button[aria-label="Play"]')).not.toBeNull(),
              )
            })
          }
        },
      }
    }),
  )
}

const shapes = shapeCases()

const feedProps = { ...slots }

/** The menu for the card with this post id, as props. */
function menuOf(postId: string) {
  return { more: moreFor(postId) }
}

/** A feed of text, image, video, link and NSFW posts, with a hairline under each. */
export const Feed = meta.story({
  name: 'Feed',
  parameters: { controls: { disable: true } },
  render: () => (
    <div className={columns.column}>
      <>
        <PostCard
          {...base}
          {...feedProps}
          {...menuOf('abc123')}
          kind="text"
          preview={PREVIEW}
          title="Our pug learned to open the back door"
        />
        <PostCard
          {...base}
          {...feedProps}
          {...menuOf('def456')}
          commentCount="312"
          commentLabel="312 comments"
          community={COMMUNITIES.Aquariums}
          href="/r/Aquariums/comments/def456/jellyfish_at_the_aquarium"
          image={sampleImage('1-1')}
          kind="image"
          postId="def456"
          time="5 hr. ago"
          title="Orange jellyfish at the aquarium, 1:1"
        />
        <PostCard
          {...base}
          {...feedProps}
          {...menuOf('ghi789')}
          community={COMMUNITIES.DogTraining}
          href="/r/DogTraining/comments/ghi789/crate_training_schedules"
          join={join}
          kind="link"
          postId="ghi789"
          thumbnail={sampleThumbnail(1)}
          time="9 hr. ago"
          title="Crate training schedules, tested over two seasons"
          url="https://example.com/soil/crate-training-schedules"
        />
        <PostCard
          {...base}
          {...feedProps}
          {...menuOf('jkl012')}
          community={{ href: '/r/DogTraining', name: 'DogTraining' }}
          href="/r/DogTraining/comments/jkl012/where_to_buy_puppy_food"
          kind="link"
          postId="jkl012"
          time="1 day ago"
          title="Where do you buy puppy food in bulk?"
          url="https://example.com/shop/puppy-food"
        />
        <PostCard
          {...base}
          {...feedProps}
          {...menuOf('pqr678')}
          community={COMMUNITIES.DogTraining}
          href="/r/DogTraining/comments/pqr678/black_puppy"
          image={sampleImage('3-4')}
          kind="image"
          postId="pqr678"
          time="6 hr. ago"
          title="Black puppy, 3:4"
        />
        <PostCard
          {...base}
          {...feedProps}
          {...menuOf('stu901')}
          community={COMMUNITIES.FjordViews}
          href="/r/FjordViews/comments/stu901/fjord_from_a_cliff"
          image={sampleImage('16-9')}
          kind="image"
          postId="stu901"
          time="7 hr. ago"
          title="Fjord from a cliff, 16:9"
        />
        <PostCard
          {...base}
          {...feedProps}
          {...menuOf('vwx234')}
          community={COMMUNITIES.WinterWaterfalls}
          href="/r/WinterWaterfalls/comments/vwx234/frozen_waterfall"
          kind="video"
          postId="vwx234"
          time="8 hr. ago"
          title="Frozen waterfall, 9:16"
          video={{
            height: 16,
            player: <CardPlayer label="Frozen waterfall, 9:16" ratio="9-16" />,
            width: 9,
          }}
        />
        <PostCard
          {...base}
          {...feedProps}
          {...menuOf('yza567')}
          community={COMMUNITIES.Aquariums}
          gate
          href="/r/Aquariums/comments/yza567/nsfw_jellyfish"
          image={sampleImage('2-3')}
          kind="image"
          nsfw
          postId="yza567"
          time="10 hr. ago"
          title="Orange jellyfish, 2:3, behind the NSFW blur"
        />
        <PostCard
          {...base}
          {...feedProps}
          {...menuOf('mno345')}
          community={{ href: '/r/BlanketForts', name: 'BlanketForts', src: sampleAvatar(1) }}
          href="/r/BlanketForts/comments/mno345/blanket_fort"
          kind="text"
          nsfw
          postId="mno345"
          preview="A short note about the blanket fort and the dog who claimed it first."
          time="2 days ago"
          title="The blanket fort is finished, after four years of waiting"
        />
      </>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const cards = canvasElement.querySelectorAll('article')
    await expect(cards).toHaveLength(9)
    // Each hairline sits 4px under its card, and the next card starts 4px below it.
    for (let i = 1; i < cards.length; i++) {
      const above = cards[i - 1]!.getBoundingClientRect()
      const below = cards[i]!.getBoundingClientRect()
      await expect(Math.round(below.top - above.bottom)).toBe(9)
    }
  },
})

/**
 * Wide counts: 4 characters in the vote pill and the comments pill, in a 360px-wide screen (328px
 * of content). The row never wraps or scrolls, and Save drops its label to fit. Its name stays
 * "Save". The same row with room to spare keeps the label. All three marks and Join on a 360px
 * screen run in the order pinned, locked, archived, left of Join and "...", and nothing overlaps
 * or overflows: the community name gives up room first. At 320px, the narrowest screen, the name
 * gives up room down to an ellipsis or the avatar alone, and nothing passes the card's padding.
 *
 * @summary the action row and the crowded header on narrow screens
 */
export const NarrowScreens = meta.story({
  name: 'Narrow screens',
  ...mergedStory(narrowCases),
})

/**
 * Without a thumbnail, a long title wraps to as many lines as it needs. It is never clamped. A
 * long community name gets an ellipsis, and the time and the "..." button stay on screen.
 *
 * @summary a post with a very long title, and one from a community with a very long name
 */
export const LongTitleAndNames = meta.story({
  name: 'Long title and names',
  ...mergedStory(longCases),
})

/**
 * Photos and videos in eleven shapes, from 9:16 to 4:1, each in its own card. The box is as high as
 * the shape asks, between 220px and 540px. Where the photo doesn't fill the box, a blurred copy of
 * it fills the rest. A video's box follows the same rules on black, with no blurred copy; its
 * player sits above the card's link, so a click on it plays the video and doesn't open the post.
 *
 * @summary image and video posts in every aspect ratio
 */
export const Shapes = meta.story({
  name: 'Image and video shapes',
  ...mergedStory(shapes),
})

/** The video's play runs here, out of the sidebar, so the story above never leaves its named state. */
export const ShapesPlay = Shapes.extend({
  name: 'Image and video shapes play',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: playCases(shapes, { interactive: true }),
})

/**
 * Held with a finger, and while its menu is open: gray with a thin edge and 16px corners, a
 * little smaller unless motion is reduced. Only a feed card with a menu can be held.
 *
 * @summary a post card being held
 */
export const Held = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { ...base, ...text },
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector('article')!
    await expect(card).toHaveAttribute('data-holdable')
    await expect(card.querySelector('h2 a')).toHaveAttribute('data-card-link')
    card.setAttribute('data-held', '')
    const style = getComputedStyle(card)
    await expect(style.borderTopLeftRadius).toBe('16px')
    await expect(style.backgroundColor).toBe(byTheme('rgb(246, 248, 249)', 'rgb(24, 28, 31)'))
    await expect(style.boxShadow).toContain('inset')
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    await expect(style.scale).toBe(still ? 'none' : '0.98')
  },
})

/** With the browser's text size at 32px the action row stays inside the card's padding. */
export const ActionRowLargeText = meta.story({
  name: 'Action row with large text',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { ...base, ...text },
  render: (args) => (
    <div style={{ inlineSize: 375, maxInlineSize: '100%' }}>
      <PostCard {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const root = canvasElement.ownerDocument.documentElement
    root.style.fontSize = '32px'
    try {
      const card = canvasElement.querySelector('article')!
      const last = card.querySelector('footer')!.lastElementChild!.getBoundingClientRect()
      const padding = parseFloat(getComputedStyle(card).paddingRight)
      await expect(last.right).toBeLessThanOrEqual(card.getBoundingClientRect().right - padding)
    } finally {
      root.style.fontSize = ''
    }
  },
})
