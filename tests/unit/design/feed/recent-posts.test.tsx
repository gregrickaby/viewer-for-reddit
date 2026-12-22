// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  RecentPosts,
  RecentPostsSkeleton,
  type RecentPost,
} from '@/components/design/feed/recent-posts'

const row: RecentPost = {
  id: 'abc',
  href: '/r/pics/comments/abc/a_post',
  title: 'A post',
  community: 'pics',
  communityHref: '/r/pics',
  time: '1 hr. ago',
  dateTime: '2026-01-01T00:00:00Z',
  score: 1,
  comments: 3400,
}

afterEach(cleanup)

describe('RecentPosts', () => {
  it('lists posts with their counts and a Clear button', () => {
    render(<RecentPosts clearAction={vi.fn()} posts={[row]} />)
    expect(screen.getByRole('complementary', { name: 'Recent posts' })).toBeDefined()
    expect(screen.getByRole('link', { name: 'A post' }).getAttribute('href')).toBe(row.href)
    expect(screen.getByText('1 upvote · 3.4K comments')).toBeDefined()
    expect(screen.getByRole('button', { name: 'Clear' }).getAttribute('type')).toBe('submit')
  })

  it('marks NSFW and spoiler posts, covers their picture and leaves out a hidden score', () => {
    const { container } = render(
      <RecentPosts
        clearAction={vi.fn()}
        posts={[
          {
            ...row,
            score: null,
            nsfw: true,
            spoiler: true,
            gate: true,
            thumb: { src: 'https://i.redd.it/a.jpg', blurred: 'https://preview.redd.it/b.jpg' },
          },
        ]}
      />,
    )
    expect(screen.getByText('NSFW')).toBeDefined()
    expect(screen.getByText('Spoiler')).toBeDefined()
    expect(screen.getByText('3.4K comments')).toBeDefined()
    const sources = [...container.querySelectorAll('img')].map((img) => img.getAttribute('src'))
    expect(sources).not.toContain('https://i.redd.it/a.jpg')
    expect(sources).toContain('https://preview.redd.it/b.jpg')
  })

  it('has a placeholder that counts as the box, so the column holds its place', () => {
    const { container } = render(<RecentPostsSkeleton />)
    expect(container.querySelector('[data-recent-posts]')).not.toBeNull()
  })
})
