import { cloneElement, isValidElement, use, type ReactElement, type ReactNode } from 'react'
// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { FeedSource } from '@/lib/reddit/reads'
import type { Page, PostView, SubredditView } from '@/lib/view-models'
import { subredditView } from '@/tests/helpers/views'

const getFeed = vi.fn<() => Promise<Page<PostView>>>()
const getSubreddit = vi.fn(async (name: string) => subredditView({ name }))
vi.mock('@/lib/reddit/reads', () => ({ getFeed, getSubreddit }))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ theme: 'system', blurNsfw: false, feedView: 'card' })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_000_000_000) }))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn() } }))
vi.mock('@/app/actions/settings', () => ({ setFeedView: vi.fn() }))
vi.mock('@/app/actions/things', () => ({ vote: vi.fn(), setSaved: vi.fn() }))
vi.mock('next/navigation', () => ({
  notFound: vi.fn(),
  redirect: vi.fn(),
  unstable_rethrow: vi.fn(),
  useRouter: () => ({ replace: vi.fn() }),
}))

const { ListingFeed } = await import('@/components/feed/listing-feed')
const { RedditForbiddenError } = await import('@/lib/reddit/errors')

interface Props {
  children?: ReactNode
  fallback?: ReactNode
}

/**
 * Makes a server tree renderable in the DOM: each async component becomes one that suspends on
 * the single call of the original, so the Suspense boundaries behave as they do on a page.
 */
function live(node: ReactNode): ReactNode {
  if (Array.isArray(node)) return node.map(live)
  if (!isValidElement<Props>(node)) return node
  const { type, props, key } = node as ReactElement<Props>
  if (typeof type === 'function' && type.constructor.name === 'AsyncFunction') {
    const promise = (type as (props: Props) => Promise<ReactNode>)(props).then(live)
    const Await = () => use(promise)
    return <Await key={key} />
  }
  const next: Props = {}
  if ('children' in props) next.children = live(props.children)
  if ('fallback' in props) next.fallback = live(props.fallback)
  return cloneElement(node, next)
}

const feed = (source: FeedSource) => (
  <>
    {live(
      ListingFeed({
        base: '/r/pics',
        errorTitle: "Couldn't load posts",
        idPrefix: 'listing',
        searchParams: Promise.resolve({}),
        sorts: ['hot', 'new'],
        source,
      }),
    )}
  </>
)

/** Renders up to the point where only the posts are still being read. */
async function open(source: FeedSource = { type: 'subreddit', name: 'pics' }) {
  let settle!: { answer: (page: Page<PostView>) => void; refuse: (error: Error) => void }
  getFeed.mockReturnValue(
    new Promise((answer, refuse) => {
      settle = { answer, refuse }
    }),
  )
  await act(async () => void render(feed(source)))
  await vi.waitFor(() => expect(getFeed).toHaveBeenCalled())
  return settle
}

afterEach(() => {
  cleanup()
  getFeed.mockReset()
})

describe('the sort and View menus of a community', () => {
  it('stay the same elements, with focus kept, when the posts arrive', async () => {
    const posts = await open()
    const sort = screen.getByRole('button', { name: 'Sort by: Hot' })
    const menu = document.getElementById(sort.getAttribute('popovertarget')!)
    sort.focus()
    await act(async () => posts.answer({ items: [], after: null, before: null }))
    expect(await screen.findByText('Nothing here yet')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sort by: Hot' })).toBe(sort)
    expect(document.getElementById(sort.getAttribute('popovertarget')!)).toBe(menu)
    expect(document.activeElement).toBe(sort)
    expect(document.querySelector('[data-feed-refused]')).toBeNull()
  })

  it('are hidden once the community refuses its posts', async () => {
    const posts = await open()
    await act(async () => posts.refuse(new RedditForbiddenError('private')))
    const title = await screen.findByText('This community is private')
    expect(title.closest('[data-feed-refused]')).toBeTruthy()
  })

  it('stay on a feed of several communities that is refused', async () => {
    const posts = await open({ type: 'multi', owner: 'bob', name: 'news' })
    await act(async () => posts.refuse(new RedditForbiddenError('private')))
    expect(await screen.findByText('This community is private')).toBeTruthy()
    expect(document.querySelector('[data-feed-refused]')).toBeNull()
  })

  it("stay when the read fails some other way, which isn't a refusal", async () => {
    const { RedditRateLimitError } = await import('@/lib/reddit/errors')
    const posts = await open()
    await act(async () => posts.refuse(new RedditRateLimitError(9)))
    expect(await screen.findByText('Reddit is asking us to slow down')).toBeTruthy()
    expect(document.querySelector('[data-feed-refused]')).toBeNull()
  })
})

describe("the menus while the community's details are still being read", () => {
  const sorts = () => screen.queryAllByRole('button', { name: /^Sort by:/ })
  const noPosts = { items: [], after: null, before: null }

  /** Opens the page with the details pending, and the posts already in. */
  async function openWithoutDetails() {
    let details!: { answer: (view: SubredditView) => void; fail: (error: Error) => void }
    getSubreddit.mockReturnValueOnce(
      new Promise((answer, fail) => {
        details = { answer, fail }
      }),
    )
    const posts = await open()
    await act(async () => posts.answer(noPosts))
    expect(await screen.findByText('Nothing here yet')).toBeTruthy()
    expect(sorts()).toHaveLength(0)
    return details
  }

  it('appear once when the details arrive after the posts', async () => {
    const details = await openWithoutDetails()
    await act(async () => details.answer(subredditView({ name: 'pics' })))
    await vi.waitFor(() => expect(sorts()).toHaveLength(1))
    expect(document.querySelectorAll('[id="listing-sort"]')).toHaveLength(1)
  })

  it('appear when the details fail with a 500', async () => {
    const { RedditApiError } = await import('@/lib/reddit/errors')
    const details = await openWithoutDetails()
    await act(async () => details.fail(new RedditApiError('Reddit is down', 500)))
    await vi.waitFor(() => expect(sorts()).toHaveLength(1))
  })
})
