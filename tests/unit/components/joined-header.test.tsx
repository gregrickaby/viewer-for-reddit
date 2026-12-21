import { describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

vi.mock('@/components/feed/listing-feed', () => ({
  ListingBackLink: () => null,
  ListingFeedSkeleton: () => null,
  ListingFeed: ({ header }: { header: React.ReactNode }) => <>{header}</>,
}))
vi.mock('@/components/subreddit/subreddit-header', () => ({
  SubredditHeader: () => null,
  SubredditHeaderSkeleton: () => null,
}))

const { default: SubredditPage } = await import('@/app/(app)/r/[subreddit]/page')

const show = (subreddit: string) =>
  renderServer(
    <SubredditPage params={Promise.resolve({ subreddit })} searchParams={Promise.resolve({})} />,
  )

describe('/r/a+u_name', () => {
  it('names a profile subreddit as the person and links to their profile', async () => {
    const out = await show('pics+u_spez')
    const header = out.match(/<h1[^>]*>[\s\S]*?<\/h1>/)?.[0] ?? ''
    expect(header).toContain('r/pics')
    expect(header).toContain('u/spez')
    expect(header).not.toContain('r/u_spez')
    expect(header).toContain('href="/r/pics"')
    expect(header).toContain('href="/user/spez"')
  })
})
