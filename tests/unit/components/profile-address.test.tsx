// @vitest-environment happy-dom
import type * as Navigation from 'next/navigation'
import { cleanup, render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ActivityComment } from '@/components/design/comments/activity-comment'
import { Community } from '@/components/design/community/community'
import { CommunityHeader } from '@/components/design/community/community-header'
import { CommunityPicker } from '@/components/design/post/community-picker'
import { PostCard } from '@/components/design/post/post-card'
import { Icon, type IconName } from '@/components/design/ui/icon'
import { mapRecentPost } from '@/components/feed/recent-sidebar'
import { renderServer } from '@/tests/helpers/render-server'
import { postView } from '@/tests/helpers/views'

/** What `/r/u_Fern_Keeper/about` answers, or an error. */
const reddit = vi.hoisted(() => ({ about: null as object | Error | null }))

const { redditFetch } = vi.hoisted(() => ({
  redditFetch: vi.fn(async (path: string): Promise<unknown> => {
    if (path.endsWith('/about')) {
      if (reddit.about instanceof Error) throw reddit.about
      return {
        kind: 't5',
        data: {
          id: 'abc',
          display_name: 'u_Fern_Keeper',
          name: 't5_abc',
          url: '/user/Fern_Keeper/',
          title: 'Fern_Keeper',
          subreddit_type: 'user',
          created_utc: 1_600_000_000,
          user_is_subscriber: false,
          ...reddit.about,
        },
      }
    }
    return path === '/api/multi/mine' ? [] : { kind: 'Listing', data: { children: [] } }
  }),
}))
const viewer = vi.hoisted(() => ({ name: 'fern_keeper' }))

vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ theme: 'system', blurNsfw: false, feedView: 'card' })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_000_000_000) }))
vi.mock('@/lib/auth/session', () => ({
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: viewer.name })),
  getUsername: vi.fn(async () => viewer.name),
  SessionUnavailableError: class extends Error {},
}))
vi.mock('@/app/actions/settings', () => ({ setFeedView: vi.fn() }))
vi.mock('@/app/actions/subscriptions', () => ({ setSubscription: vi.fn() }))
vi.mock('@/app/actions/multis', () => ({ setMembership: vi.fn() }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  useRouter: () => ({ replace: vi.fn() }),
}))
vi.mock('@/components/search/search-results', () => ({ SearchResults: () => null }))

const { default: SubredditPage } = await import('@/app/(app)/r/[subreddit]/page')
const { default: SearchPage, generateMetadata } =
  await import('@/app/(app)/r/[subreddit]/search/page')
const { clearCommunityPanels } = await import('@/lib/reddit/community-panel')

afterEach(() => {
  cleanup()
  clearCommunityPanels()
  reddit.about = null
  viewer.name = 'fern_keeper'
})

async function page() {
  const out = await renderServer(
    <SubredditPage
      params={Promise.resolve({ subreddit: 'u_Fern_Keeper' })}
      searchParams={Promise.resolve({})}
    />,
    { progressiveChunkSize: Infinity },
  )
  document.body.innerHTML = out
  return document.body
}

const headings = (body: HTMLElement) =>
  [...body.querySelectorAll('h1, h2')].map((heading) => heading.textContent)

const follows = (body: HTMLElement) =>
  [...body.querySelectorAll('button')].filter((button) => button.textContent === 'Follow').length

const path = (name: IconName) =>
  /<path d="([^"]+)"/.exec(renderToStaticMarkup(<Icon name={name} />))![1]!

function expectPerson(element: Element) {
  expect(element.innerHTML).toContain(path('you-filled'))
  expect(element.innerHTML).not.toContain(path('community-fill'))
}

describe("a profile's community page", () => {
  it('names the person as u/name in its headings', async () => {
    const body = await page()
    expect(headings(body)).toContain('u/Fern_Keeper')
    expect(body.textContent).not.toMatch(/r\/(u_)?Fern_Keeper/)
  })

  it("names the person as u/name when Reddit doesn't call it a user", async () => {
    reddit.about = { subreddit_type: 'public' }
    const body = await page()
    expect(headings(body)).toContain('u/Fern_Keeper')
    expect(body.textContent).not.toMatch(/r\/(u_)?Fern_Keeper/)
  })

  it('names the person as u/name when it cannot be read', async () => {
    reddit.about = new Error('Reddit is down')
    const body = await page()
    expect(body.textContent).not.toMatch(/r\/u_/)
  })

  it('offers no Follow on your own, whatever the capitals', async () => {
    expect(follows(await page())).toBe(0)
  })

  it("offers Follow on someone else's, in the header and the sidebar", async () => {
    viewer.name = 'bob'
    expect(follows(await page())).toBe(2)
  })

  it('shows the person icon when the profile has no picture', async () => {
    expectPerson((await page()).querySelector('header')!)
  })

  it('names the person on its search page', async () => {
    const params = Promise.resolve({ subreddit: 'u_Fern_Keeper' })
    const searchParams = Promise.resolve({})
    const out = await renderServer(<SearchPage params={params} searchParams={searchParams} />)
    document.body.innerHTML = out
    expect(document.body.textContent).toContain('Search u/Fern_Keeper')
    expect(document.body.textContent).not.toMatch(/r\/u_/)
    expect((await generateMetadata({ params, searchParams })).title).toBe('Search in u/Fern_Keeper')
  })
})

describe('a profile without a picture', () => {
  it.each([
    ['a community link', <Community href="/user/fern" key="a" name="u_fern" />],
    [
      'the community header',
      <CommunityHeader banner={null} icon={null} key="b" members={null} name="u_fern" />,
    ],
    [
      'the community picker',
      <CommunityPicker
        communities={[]}
        id="picker"
        key="c"
        selected={{ name: 'u_fern', icon: null }}
      />,
    ],
    [
      'a profile comment',
      <ActivityComment
        author="fern"
        community={{ name: 'u_fern', href: '/user/fern' }}
        dateTime="2026-01-01T00:00:00.000Z"
        key="d"
        permalink="/r/u_fern/comments/abc/t/c1"
        postHref="/r/u_fern/comments/abc/t"
        postTitle="A title"
        time="now"
      />,
    ],
    [
      "a post page's header",
      <PostCard
        commentCount="0"
        commentLabel="0 comments"
        community={{ name: 'u_fern', href: '/user/fern' }}
        dateTime="2026-01-01T00:00:00.000Z"
        href="/r/u_fern/comments/abc/t"
        key="e"
        kind="text"
        layout="post"
        more={null}
        postId="abc"
        save={null}
        share={null}
        time="now"
        title="A title"
        vote={null}
      />,
    ],
  ])('shows the person icon in %s', (_, element) => {
    const { container } = render(element)
    expect(container.innerHTML).toContain(path('you-filled'))
    expect(container.innerHTML).not.toContain(path('community-fill'))
  })

  it('links its recent post to the profile', () => {
    const row = mapRecentPost(postView({ subreddit: 'u_fern' }), { blurNsfw: false, now: 0 })
    expect(row.communityHref).toBe('/user/fern')
  })
})
