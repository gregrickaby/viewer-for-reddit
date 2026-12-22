// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { taglineOf } from '@/lib/format'
import { subredditView } from '@/tests/helpers/views'

vi.mock('@/app/actions/subscriptions', () => ({ setSubscription: vi.fn() }))
vi.mock('@/app/actions/multis', () => ({ setMembership: vi.fn() }))

const { SubscriptionRows } = await import('@/components/subscriptions/subscription-rows')
const { SearchCommunityRows } = await import('@/components/search/search-rows')
const { CommunityHeader } = await import('@/components/design/community/community-header')

afterEach(cleanup)

const community = subredditView({
  name: 'pics',
  fullname: 't5_pics',
  href: '/r/pics',
  title: 'Pictures of the world',
})

describe('taglineOf', () => {
  it('keeps a title that says more than the name', () => {
    expect(taglineOf(' Pictures of the world ', 'pics')).toBe('Pictures of the world')
  })

  it('skips an empty title and one that only repeats the name', () => {
    for (const title of ['', '   ', 'pics', 'PICS', 'r/Pics', 'R/pics ']) {
      expect(taglineOf(title, 'pics')).toBeUndefined()
    }
  })
})

describe('the community tagline', () => {
  it('shows in the community header', () => {
    const { container } = render(
      <CommunityHeader
        banner={null}
        icon={null}
        members={10}
        name="pics"
        tagline="Pictures of the world"
      />,
    )
    expect(container.textContent).toContain('Pictures of the world')
  })

  it('shows on community rows in search and on Subscriptions rows', () => {
    for (const rows of [
      <SearchCommunityRows blurNsfw={false} items={[community]} key="search" />,
      <SubscriptionRows items={[community]} key="subscriptions" multis={undefined} />,
    ]) {
      const { container, unmount } = render(rows)
      expect(container.textContent).toContain('Pictures of the world')
      unmount()
    }
  })

  it('is left off a row when it repeats the name', () => {
    const items = [{ ...community, title: 'r/Pics' }]
    const search = render(<SearchCommunityRows blurNsfw={false} items={items} />)
    expect(search.container.textContent).not.toContain('r/Pics')
    search.unmount()
    const subscriptions = render(<SubscriptionRows items={items} multis={undefined} />)
    expect(subscriptions.container.textContent).not.toContain('r/Pics')
  })
})
