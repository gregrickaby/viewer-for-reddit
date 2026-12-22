import type { ReactElement } from 'react'
// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Settings from '@/lib/settings'
import { renderServer } from '@/tests/helpers/render-server'
import { subredditView, userView } from '@/tests/helpers/views'

const state = { subreddit: subredditView(), subscriptions: [subredditView()], blurNsfw: true }
vi.mock('@/lib/reddit/reads', () => ({
  getSubreddit: vi.fn(async () => state.subreddit),
  getMySubscriptions: vi.fn(async () => state.subscriptions),
  getMyMultis: vi.fn(async () => []),
}))
vi.mock('@/lib/settings', async (importOriginal) => ({
  ...(await importOriginal<typeof Settings>()),
  getSettings: vi.fn(async () => ({ theme: 'system', blurNsfw: state.blurNsfw, feedView: 'card' })),
}))
vi.mock('@/lib/auth/session', () => ({ getUsername: vi.fn(async () => 'bob') }))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_000_000_000) }))
vi.mock('@/app/actions/subscriptions', () => ({ setSubscription: vi.fn() }))
vi.mock('@/app/actions/multis', () => ({ setMembership: vi.fn() }))
vi.mock('next/navigation', () => ({
  usePathname: () => '/home',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  unstable_rethrow: vi.fn(),
}))

const { AppSidebar } = await import('@/components/shell/app-sidebar')
const { SubredditHeader } = await import('@/components/subreddit/subreddit-header')
const { SearchCommunityRows, SearchPersonRows } = await import('@/components/search/search-rows')
const { ProfileAboutSection } = await import('@/components/profile/profile-sections')

const icon = 'https://styles.redditmedia.com/i.png'

beforeEach(() => {
  state.blurNsfw = true
  state.subreddit = subredditView({ nsfw: true, icon })
  state.subscriptions = [subredditView({ nsfw: true, icon })]
})
afterEach(cleanup)

describe('an NSFW community under the blur setting', () => {
  it('has its picture blurred in the sidebar', async () => {
    const out = await renderServer(<AppSidebar />, { progressiveChunkSize: Infinity })
    expect(out).toContain('class="blurred"')
    state.blurNsfw = false
    expect(await renderServer(<AppSidebar />, { progressiveChunkSize: Infinity })).not.toContain(
      'class="blurred"',
    )
  })

  it('has its picture blurred in its header', async () => {
    const header = () => SubredditHeader({ params: Promise.resolve({ subreddit: 'pics' }) })
    expect(await renderServer(await header())).toContain('data-blurred="true"')
    state.blurNsfw = false
    expect(await renderServer(await header())).not.toContain('data-blurred')
  })
})

/** A `key` on the button would replace it when the server's answer changes, and drop focus. */
describe('the Join or Follow button, when the page is drawn again', () => {
  async function keeps(draw: (subscribed: boolean) => Promise<ReactElement> | ReactElement) {
    const { rerender } = render(await draw(false))
    const button = screen.getByRole('button', { name: /^(Join|Follow)/ })
    const next = await draw(true)
    await act(async () => rerender(next))
    expect(screen.getByRole('button', { name: /^(Joined|Following)/ })).toBe(button)
  }

  it('is the same one on a community row', async () => {
    await keeps((subscribed) => (
      <ul>
        <SearchCommunityRows blurNsfw={false} items={[subredditView({ subscribed })]} />
      </ul>
    ))
  })

  it('is the same one on a person row', async () => {
    await keeps((subscribed) => (
      <ul>
        <SearchPersonRows blurNsfw={false} items={[subredditView({ kind: 'user', subscribed })]} />
      </ul>
    ))
  })

  it('is the same one in a community header', async () => {
    await keeps((subscribed) => {
      state.subreddit = subredditView({ subscribed })
      return SubredditHeader({ params: Promise.resolve({ subreddit: 'pics' }) })
    })
  })

  it('is the same one on a profile', async () => {
    await keeps(async (followed) => {
      const user = userView({ followed })
      const about = await ProfileAboutSection({
        read: Promise.resolve({ ok: true, profile: { kind: 'active', user } }),
      })
      return about!
    })
  })
})
