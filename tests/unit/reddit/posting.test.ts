import { beforeEach, describe, expect, it, vi } from 'vitest'

const redditFetch = vi.fn<(path: string, request: unknown) => Promise<unknown>>()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
vi.mock('@/lib/auth/session', () => ({
  SessionUnavailableError: class extends Error {},
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: 'me' })),
}))
const readSubreddit = vi.fn()
vi.mock('@/lib/reddit/reads', () => ({ readSubreddit }))

const { getPostingCommunity, getPostingRules } = await import('@/lib/reddit/posting')

const about = (more: object = {}) => ({
  id: '2qh0u',
  display_name: 'pics',
  title: 'Pictures',
  subreddit_type: 'public',
  submission_type: 'any',
  ...more,
})

beforeEach(() => {
  readSubreddit.mockResolvedValue(about())
  redditFetch.mockReset().mockResolvedValue({})
})

describe('getPostingCommunity', () => {
  it('takes links and text in an open community', async () => {
    await expect(getPostingCommunity('pics')).resolves.toMatchObject({
      name: 'pics',
      blocked: null,
      links: true,
      body: 'optional',
      spoilers: true,
    })
    expect(redditFetch).toHaveBeenCalledWith('/api/v1/pics/post_requirements', { token: 'tok' })
  })

  it.each([
    [{ user_is_banned: true }, {}, { blocked: 'banned' }],
    [{ subreddit_type: 'restricted' }, {}, { blocked: 'restricted' }],
    [{ subreddit_type: 'restricted', user_is_contributor: true }, {}, { blocked: null }],
    [{}, { is_flair_required: true }, { blocked: 'flair' }],
    [{ submission_type: 'self' }, {}, { links: false, body: 'optional' }],
    [{ submission_type: 'link' }, {}, { links: true, body: 'none' }],
    [{}, { body_restriction_policy: 'notAllowed' }, { body: 'none' }],
    [{}, { body_restriction_policy: 'required' }, { body: 'required' }],
    [{ spoilers_enabled: false }, {}, { spoilers: false }],
  ])('reads %o with %o', async (community, requirements, expected) => {
    readSubreddit.mockResolvedValue(about(community))
    redditFetch.mockResolvedValue(requirements)
    await expect(getPostingCommunity('pics')).resolves.toMatchObject(expected)
  })

  it('still answers when the requirements fail', async () => {
    redditFetch.mockRejectedValue(new Error('down'))
    await expect(getPostingCommunity('pics')).resolves.toMatchObject({ blocked: null })
  })
})

describe('getPostingRules', () => {
  it('keeps the rules for posts, sanitized', async () => {
    redditFetch.mockResolvedValue({
      rules: [
        { short_name: 'Be kind', description_html: '<p>Yes<script>x</script></p>', kind: 'all' },
        { short_name: 'No spam', kind: 'link' },
        { short_name: 'Comments only', kind: 'comment' },
      ],
    })
    const rules = await getPostingRules('pics')
    expect(rules.map((rule) => rule.name)).toEqual(['Be kind', 'No spam'])
    expect(String(rules[0]!.description)).not.toContain('script')
    expect(rules[1]!.description).toBeNull()
  })

  it('has none when the read fails, and refuses a bad name', async () => {
    redditFetch.mockRejectedValue(new Error('down'))
    await expect(getPostingRules('pics')).resolves.toEqual([])
    await expect(getPostingRules('a/b')).rejects.toThrow()
  })
})
