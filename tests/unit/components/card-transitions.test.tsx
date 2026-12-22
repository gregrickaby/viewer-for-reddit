import type { ComponentProps } from 'react'
// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({
  default: ({
    children,
    transitionTypes,
    prefetch: _prefetch,
    ...rest
  }: ComponentProps<'a'> & { transitionTypes?: string[]; prefetch?: boolean }) => (
    <a {...rest} data-types={transitionTypes?.join(',')}>
      {children}
    </a>
  ),
}))

const { CompactPostCard } = await import('@/components/design/post/compact-post-card')
const { PostCard } = await import('@/components/design/post/post-card')
const { mapCompactCard, mapPostCard } = await import('@/components/feed/map-post-card')
const { postView } = await import('@/tests/helpers/views')

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      disconnect() {}
      observe() {}
      unobserve() {}
    },
  )
  vi.stubGlobal('matchMedia', () => ({
    addEventListener() {},
    matches: false,
    removeEventListener() {},
  }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const options = { blurNsfw: false, now: 1_700_000_000_000 + 3 * 3600_000 }
const crossposted = postView({
  title: 'My share',
  crosspostFrom: {
    subreddit: 'orig',
    author: 'someone',
    permalink: '/r/orig/comments/zzz/the_original',
    title: 'The original',
    createdUtc: 1_700_000_000 + 3600,
    score: 101,
    hideScore: false,
    numComments: 3,
  },
})

/** Every link in the card, by address, with the transition types it carries. */
function types(container: HTMLElement) {
  return [...container.querySelectorAll('a')].map((a) => [
    a.getAttribute('href'),
    a.dataset.types ?? null,
  ])
}

describe('the slide into a page from a Home card', () => {
  it('goes forward on the title, the comments, the community and the crossposted original', () => {
    const { container } = render(<PostCard {...mapPostCard(crossposted, options)} />)
    const links = types(container)
    for (const href of [
      crossposted.permalink,
      '/r/orig/comments/zzz/the_original',
      `/r/${crossposted.subreddit}`,
      '/r/orig',
    ]) {
      const found = links.filter(([target]) => target === href)
      expect(found.length, href).toBeGreaterThan(0)
      for (const [, type] of found) expect(type, href).toBe('nav-forward')
    }
    // Every in-app link in the card slides; external ones are plain anchors.
    for (const [href, type] of links) {
      if (href?.startsWith('/')) expect(type, href!).toBe('nav-forward')
    }
  })

  it('does the same in the compact row', () => {
    const { container } = render(<CompactPostCard {...mapCompactCard(crossposted, options)} />)
    const links = types(container)
    expect(links.length).toBeGreaterThan(2)
    for (const [href, type] of links) {
      if (href?.startsWith('/')) expect(type, href!).toBe('nav-forward')
    }
    expect(links.some(([href]) => href === `/r/${crossposted.subreddit}`)).toBe(true)
  })
})
