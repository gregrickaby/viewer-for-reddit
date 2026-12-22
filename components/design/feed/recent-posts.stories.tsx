import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import {
  RecentPosts,
  RecentPostsSkeleton,
  type RecentPost,
} from '@/components/design/feed/recent-posts'
import { byTheme, expectTapArea } from '@/components/design/story/play'
import { sampleAvatar, sampleImage } from '@/components/design/story/sample-media'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
/* reddit.com's right rail fill, light and dark. */
const PANEL = ['rgb(246, 248, 249)', 'rgb(0, 0, 0)'] as const

function post(id: string, over: Partial<RecentPost> = {}): RecentPost {
  return {
    id,
    href: `/r/ferngrowers/comments/${id}/a_post`,
    title: 'My fern put out three new fronds this week',
    community: 'ferngrowers',
    communityHref: '/r/ferngrowers',
    communitySrc: sampleAvatar(1),
    time: '3 hr. ago',
    dateTime: '2026-01-01T09:00:00Z',
    score: 1585,
    comments: 3387,
    ...over,
  }
}

const thumb = { src: sampleImage('3-2').src, blurred: sampleImage('3-2').blurred }

const POSTS = [
  post('one', { thumb }),
  post('two', { title: 'Which soil do you use for staghorns?', community: 'mossgrowers' }),
  post('three', { thumb, score: null, comments: 1, communitySrc: null, time: '2 days ago' }),
]

const meta = preview.meta({
  title: 'Organisms/Recent posts',
  component: RecentPosts,
  args: { clearAction: fn(), posts: POSTS },
  render: (args) => (
    <div style={{ maxWidth: 316 }}>
      <RecentPosts {...args} />
    </div>
  ),
})

/**
 * Posts with and without a picture, and one whose score is hidden.
 *
 * @summary the box with several posts
 */
export const Full = meta.story({
  play: async ({ args, canvas, userEvent }) => {
    const box = canvas.getByRole('complementary', { name: 'Recent posts' })
    await expect(getComputedStyle(box).backgroundColor).toBe(byTheme(PANEL[0], PANEL[1]))
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth)
    await expect(canvas.getAllByRole('listitem')).toHaveLength(3)
    await expect(canvas.getAllByText('1.6K upvotes · 3.4K comments')).toHaveLength(2)
    await expect(canvas.getByText('1 comment')).toBeVisible()
    await expectTapArea(canvas.getByRole('button', { name: 'Clear' }))
    await userEvent.click(canvas.getByRole('button', { name: 'Clear' }))
    await expect(args.clearAction).toHaveBeenCalled()
  },
})

/** @summary a single remembered post */
export const OnePost = meta.story({
  args: { posts: [POSTS[0]!] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: POSTS[0]!.title })).toHaveAttribute(
      'href',
      '/r/ferngrowers/comments/one/a_post',
    )
  },
})

/** @summary posts with no picture use the full width */
export const NoThumbnails = meta.story({
  name: 'No thumbnails',
  args: { posts: POSTS.map((entry) => ({ ...entry, thumb: null })) },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('img[sizes="84px"]')).toHaveLength(0)
  },
})

/** @summary covered pictures and the NSFW and spoiler marks */
export const Marked = meta.story({
  name: 'Spoiler and NSFW',
  args: {
    posts: [
      post('spoiler', { thumb, spoiler: true, gate: true }),
      post('nsfw', { thumb, nsfw: true, gate: true }),
      post('both', { nsfw: true, spoiler: true }),
    ],
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getAllByText('Spoiler')).toHaveLength(2)
    await expect(canvas.getAllByText('NSFW')).toHaveLength(2)
    await expect(canvasElement.querySelectorAll('img[sizes="84px"]')).toHaveLength(0)
  },
})

/** @summary long titles stop at two lines and long names are cut short */
export const LongTitles = meta.story({
  name: 'Long titles',
  args: {
    posts: [
      post('long', {
        thumb,
        title:
          'After six years of trying everything I could think of, this is the only way I have kept a maidenhair fern alive through a whole winter indoors',
        community: 'a_very_long_name_xyz_',
      }),
      post('word', { title: 'Pneumonoultramicroscopicsilicovolcanoconiosis'.repeat(2) }),
    ],
  },
  play: async ({ canvas }) => {
    const box = canvas.getByRole('complementary', { name: 'Recent posts' })
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth)
    for (const heading of canvas.getAllByRole('heading', { level: 3 })) {
      await expect(heading.getBoundingClientRect().height).toBeLessThanOrEqual(40)
    }
  },
})

/** @summary the placeholder while the posts load */
export const Loading = meta.story({
  render: () => (
    <div style={{ maxWidth: 316 }}>
      <RecentPostsSkeleton />
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.queryByRole('complementary')).toBeNull()
    await expect(
      canvasElement.querySelectorAll('.skeleton, [class*="skeleton"]').length,
    ).toBeGreaterThan(3)
  },
})

/** @summary the counts and the age read in the panel's secondary color */
export const Colors = meta.story({
  tags: HIDDEN,
  play: async ({ canvas }) => {
    const [counts] = canvas.getAllByText('1.6K upvotes · 3.4K comments')
    await expect(getComputedStyle(counts!).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
  },
})
