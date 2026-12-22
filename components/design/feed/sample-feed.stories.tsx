import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { SampleFeed } from '@/components/design/feed/sample-feed'
import { boxOf } from '@/components/design/story/play'
import { SAMPLE_POSTS } from '@/lib/site'

const meta = preview.meta({
  title: 'Organisms/Sample feed',
  component: SampleFeed,
  args: { href: '/api/auth/login', label: 'Sign in with Reddit', posts: SAMPLE_POSTS },
})

/**
 * Three invented posts, stacked on phones and side by side from 768px. The whole picture is one
 * link to signing in.
 *
 * @summary three sample posts as one link
 */
export const Default = meta.story({
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: 'Sign in with Reddit' })
    await expect(link).toHaveAttribute('href', '/api/auth/login')
    await expect(canvas.getAllByRole('link')).toHaveLength(1)
    await expect(canvas.queryByRole('button')).toBeNull()
    const posts = [...link.parentElement!.querySelectorAll(':scope > [aria-hidden]')]
    await expect(posts).toHaveLength(3)
    const tops = new Set(posts.map((post) => Math.round(post.getBoundingClientRect().top)))
    await expect(tops.size).toBe(matchMedia('(width >= 768px)').matches ? 1 : 3)
    // A press anywhere on the picture reaches the link.
    posts[2]!.scrollIntoView({ block: 'center' })
    const { left, top, width, height } = posts[2]!.getBoundingClientRect()
    await expect(document.elementFromPoint(left + width / 2, top + height / 2)).toBe(link)
    const score = canvas.getByText('2.4K')
    await expect(boxOf(score).height).toBe(32)
  },
})
