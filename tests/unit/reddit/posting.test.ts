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
const { requireAuth } = await import('@/lib/auth/session')
const { RedditForbiddenError } = await import('@/lib/reddit/errors')
const { markReadNow } = await import('@/lib/reddit/mappers/community')
const { clearCommunityPanels } = await import('@/lib/reddit/community-panel')

const about = (more: object = {}) => ({
  id: '2qh0u',
  display_name: 'pics',
  title: 'Pictures',
  subreddit_type: 'public',
  submission_type: 'any',
  ...more,
})

beforeEach(() => {
  clearCommunityPanels()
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
    [{}, { is_flair_required: true }, { blocked: null, flair: { required: true } }],
    [{ submission_type: 'self' }, {}, { media: { images: false, videos: false } }],
    [
      { allow_videos: false, allow_galleries: false },
      {},
      { media: { videos: false, images: true, galleries: false } },
    ],
    [{ allow_images: false }, {}, { media: { images: false, galleries: false } }],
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

describe('post flair', () => {
  const choices = {
    choices: [
      { flair_template_id: 'f1', flair_text: 'News', flair_text_editable: false },
      { flair_template_id: 'f2', flair_text: '', flair_text_editable: true },
    ],
  }
  const answer = (flair: unknown, required = false) =>
    redditFetch.mockImplementation(async (path) => {
      if (path.endsWith('flairselector')) {
        if (flair instanceof Error) throw flair
        return flair
      }
      return { is_flair_required: required }
    })
  const signIn = (scopes: string[]) =>
    vi.mocked(requireAuth).mockResolvedValue({ accessToken: 'tok', username: 'me', scopes })

  beforeEach(() => signIn(['flair']))

  it("offers the community's choices for a new post", async () => {
    answer(choices)
    await expect(getPostingCommunity('pics')).resolves.toMatchObject({
      flair: {
        status: 'ready',
        required: false,
        choices: [
          { id: 'f1', text: 'News', editable: false },
          { id: 'f2', text: 'Flair', editable: true },
        ],
      },
    })
    expect(redditFetch).toHaveBeenCalledWith('/r/pics/api/flairselector', {
      token: 'tok',
      method: 'POST',
      form: { is_newlink: true },
    })
  })

  it.each([
    [{ flair_text: ':redditgold: Workaround' }, [{ kind: 'text', text: 'Workaround' }]],
    [{ flair_text: ':redditgold:' }, [{ kind: 'text', text: 'redditgold' }]],
    [{ flair_text: 'Kickoff 12:30:45' }, [{ kind: 'text', text: 'Kickoff 12:30:45' }]],
    [
      {
        flair_text: ':gold: Fix',
        richtext: [
          { e: 'emoji', a: ':gold:', u: 'https://emoji.redditmedia.com/a/gold' },
          { e: 'text', t: ' Fix' },
        ],
      },
      [
        { kind: 'emoji', name: 'gold', src: 'https://emoji.redditmedia.com/a/gold' },
        { kind: 'text', text: ' Fix' },
      ],
    ],
  ])('shows %o without emoji codes, and keeps the text as Reddit has it', async (flair, parts) => {
    answer({ choices: [{ flair_template_id: 'f1', ...flair }] })
    await expect(getPostingCommunity('pics')).resolves.toMatchObject({
      flair: { choices: [{ text: flair.flair_text, parts }] },
    })
  })

  it('asks a sign-in from before the flair permission to sign in again, without asking Reddit', async () => {
    signIn(['submit'])
    answer(choices, true)
    await expect(getPostingCommunity('pics')).resolves.toMatchObject({
      flair: { status: 'sign-in', required: true },
    })
    expect(redditFetch).not.toHaveBeenCalledWith('/r/pics/api/flairselector', expect.anything())
  })

  it.each([{}, { choices: [] }])('has none when the community offers none (%o)', async (json) => {
    answer(json)
    await expect(getPostingCommunity('pics')).resolves.toMatchObject({ flair: null })
  })

  it.each([new RedditForbiddenError('unknown'), new Error('down'), { choices: [] }])(
    'says a required flair could not be read (%o)',
    async (flair) => {
      answer(flair, true)
      await expect(getPostingCommunity('pics')).resolves.toMatchObject({
        flair: { status: 'unavailable', required: true },
      })
    },
  )

  it('is not read where the community has flair off and needs none', async () => {
    readSubreddit.mockResolvedValue(about({ link_flair_enabled: false }))
    await expect(getPostingCommunity('pics')).resolves.toMatchObject({ flair: null })
    expect(redditFetch).toHaveBeenCalledOnce()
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

describe('the rules remembered between pages', () => {
  const rules = { rules: [{ short_name: 'Be kind' }] }

  beforeEach(() => {
    vi.mocked(requireAuth).mockResolvedValue({ accessToken: 'tok', username: 'me' })
  })

  it('are read once, and by every reader of a public community', async () => {
    const current = about()
    // As `reads` marks an about Reddit has just answered with.
    markReadNow(current as never)
    readSubreddit.mockResolvedValue(current)
    redditFetch.mockResolvedValue(rules)
    await getPostingRules('pics')
    await getPostingRules('pics')
    vi.mocked(requireAuth).mockResolvedValue({ accessToken: 'other', username: 'you' })
    await getPostingRules('pics')
    expect(redditFetch).toHaveBeenCalledTimes(1)
  })

  it('stay with the reader whose sign-in read a private community’s', async () => {
    readSubreddit.mockResolvedValue(about({ subreddit_type: 'private' }))
    redditFetch.mockResolvedValue(rules)
    await getPostingRules('pics')
    await getPostingRules('pics')
    expect(redditFetch).toHaveBeenCalledTimes(1)
    vi.mocked(requireAuth).mockResolvedValue({ accessToken: 'other', username: 'you' })
    await getPostingRules('pics')
    expect(redditFetch).toHaveBeenCalledTimes(2)
  })
})
