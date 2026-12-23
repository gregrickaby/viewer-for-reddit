import type * as Navigation from 'next/navigation'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

const getPostingCommunity = vi.fn()
const getPostingRules = vi.fn(async () => [
  { name: 'Be kind', description: '<p>Always</p>' },
  { name: 'No spam', description: null },
])
vi.mock('@/lib/reddit/posting', () => ({ getPostingCommunity, getPostingRules }))
const getMySubscriptions = vi.fn(async () => [
  { name: 'aww', kind: 'community', icon: null },
  { name: 'spez', kind: 'user', icon: null },
])
vi.mock('@/lib/reddit/reads', () => ({ getMySubscriptions }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  useRouter: () => ({ refresh: vi.fn() }),
}))
vi.mock('@/components/islands/reload-on-return', () => ({
  ReloadOnReturn: ({ children }: { children: ReactNode }) => (
    <div data-asks-again="">{children}</div>
  ),
}))
vi.mock('@/app/actions/submit', () => ({ createPost: vi.fn() }))
vi.mock('@/lib/auth/session', () => ({ getUsername: async () => 'me' }))
vi.mock('@/lib/reddit/recent', () => ({ readerTag: (name: string) => `tag-${name}` }))
vi.mock('@/lib/settings', () => ({ getSettings: async () => ({ blurNsfw: true }) }))

const { SubmitAnywhere, SubmitTo } = await import('@/components/submit/submit-screen')
const { RedditForbiddenError, RedditRateLimitError } = await import('@/lib/reddit/errors')

const community = {
  name: 'pics',
  title: 'Pictures',
  icon: null,
  nsfw: false,
  blocked: null,
  links: true,
  body: 'optional',
  spoilers: true,
}

beforeEach(() => {
  getPostingCommunity.mockResolvedValue(community)
})

describe('the create-post pages', () => {
  it('offers the joined communities, without followed people', async () => {
    const html = await renderServer(await SubmitAnywhere())
    expect(html).toContain('Select Community')
    expect(html).toContain('href="/r/aww/submit"')
    expect(html).not.toContain('r/spez')
  })

  it('says when there is no community to offer, with a way to find one', async () => {
    getMySubscriptions.mockResolvedValueOnce([])
    const html = await renderServer(await SubmitAnywhere())
    expect(html).toContain('No communities to show')
    expect(html).toContain('href="/search"')
  })

  it("counts down a rate limit on the community's read", async () => {
    getPostingCommunity.mockRejectedValue(new RedditRateLimitError(30))
    const html = await renderServer(await SubmitTo({ name: 'pics' }))
    expect(html).toContain('Reddit is asking us to slow down')
    expect(html).not.toContain("You can't post in")
  })

  it.each([
    ['quarantined', true],
    ['unknown', true],
    ['private', false],
  ] as const)('asks again on return after a %s refusal: %s', async (reason, asks) => {
    getPostingCommunity.mockRejectedValue(new RedditForbiddenError(reason))
    const html = await renderServer(await SubmitTo({ name: 'pics' }))
    expect(html).toContain('t post in r/pics')
    expect(html.includes('data-asks-again')).toBe(asks)
  })

  it('shows the form and the rules for a community', async () => {
    const html = await renderServer(await SubmitTo({ name: 'pics' }))
    expect(html).toContain('name="title"')
    expect(html).toContain('value="pics"')
    expect(html).toContain('Be kind')
  })

  it.each([
    ['banned', /banned here/],
    ['restricted', /restricted/],
  ])('says why a %s community takes no post here', async (blocked, message) => {
    getPostingCommunity.mockResolvedValue({ ...community, blocked })
    const html = await renderServer(await SubmitTo({ name: 'pics' }))
    expect(html).toMatch(message)
    expect(html).not.toContain('name="title"')
  })

  it('shows no rules box for a community without rules', async () => {
    getPostingRules.mockResolvedValueOnce([])
    const html = await renderServer(await SubmitTo({ name: 'pics' }))
    expect(html).toContain('name="title"')
    expect(html).not.toContain('pics rules')
    expect(html).not.toContain('<aside')
  })

  it("names a profile's community as the person", async () => {
    getPostingCommunity.mockResolvedValue({ ...community, name: 'u_fernfan' })
    const html = await renderServer(await SubmitTo({ name: 'u_fernfan' }))
    expect(html).toContain('Create post in u/fernfan')
    expect(html).not.toContain('r/u_fernfan<')
    expect(html).toContain('value="u_fernfan"')
  })

  it('takes a post in a community that requires flair, with its picker and tabs', async () => {
    getPostingCommunity.mockResolvedValue({
      ...community,
      media: { images: true, videos: true, galleries: true },
      flair: { status: 'ready', required: true, choices: [{ id: 'f1', text: 'News' }] },
    })
    const html = await renderServer(await SubmitTo({ name: 'pics' }))
    expect(html).toContain('name="title"')
    expect(html).toContain('Add flair (required)')
    expect(html).toContain('value="f1"')
    expect(html).not.toContain('reddit.com/r/pics/submit')
  })

  it('names a private community', async () => {
    getPostingCommunity.mockRejectedValue(new RedditForbiddenError('private'))
    const html = await renderServer(await SubmitTo({ name: 'pics' }))
    expect(html).toContain('This community is private.')
  })
})
