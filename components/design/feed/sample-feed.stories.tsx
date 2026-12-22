import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { SampleFeed } from '@/components/design/feed/sample-feed'
import { boxOf } from '@/components/design/story/play'
import { inPublicFont } from '@/components/design/story/public-frame'
import { SAMPLE_POSTS } from '@/lib/site'

const meta = preview.meta({
  title: 'Organisms/Sample feed',
  decorators: [inPublicFont],
  component: SampleFeed,
  args: { href: '/api/auth/login', label: 'Sign in with Reddit', posts: SAMPLE_POSTS },
})

/**
 * A framed sketch of the app: a search bar, the sorts, and three invented posts. The whole picture
 * is one link to signing in.
 *
 * @summary the framed sketch of the feed as one link
 */
export const Default = meta.story({
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: 'Sign in with Reddit' })
    await expect(link).toHaveAttribute('href', '/api/auth/login')
    await expect(canvas.getAllByRole('link')).toHaveLength(1)
    await expect(canvas.queryByRole('button')).toBeNull()
    const posts = [...link.parentElement!.querySelectorAll(':scope > div[aria-hidden]')]
    await expect(posts).toHaveLength(3)
    const tops = new Set(posts.map((post) => Math.round(post.getBoundingClientRect().top)))
    await expect(tops.size).toBe(3)
    await expect(canvas.getByText('Rising').closest('[aria-hidden]')).not.toBeNull()
    // A press anywhere on the picture reaches the link.
    posts[2]!.scrollIntoView({ block: 'center' })
    const { left, top, width, height } = posts[2]!.getBoundingClientRect()
    await expect(document.elementFromPoint(left + width / 2, top + height / 2)).toBe(link)
    const score = canvas.getByText('2.4K')
    await expect(boxOf(score).height).toBe(32)
  },
})
