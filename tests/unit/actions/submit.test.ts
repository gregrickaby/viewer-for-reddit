import { beforeEach, describe, expect, it, vi } from 'vitest'

const redditFetch = vi.fn<(path: string, request: unknown) => Promise<unknown>>()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
const posted = { scripted: true }
vi.mock('next/headers', () => ({
  headers: async () => new Headers(posted.scripted ? { 'next-action': 'abc' } : {}),
}))
const redirect = vi.fn()
vi.mock('next/navigation', () => ({ redirect, unstable_rethrow: vi.fn() }))
const refresh = vi.fn()
vi.mock('next/cache', () => ({ refresh }))
const waitForPost = vi.fn()
vi.mock('@/lib/reddit/processing', () => ({ waitForPost }))
const getUsername = vi.fn(async (): Promise<string | null> => 'spez')
vi.mock('@/lib/auth/session', () => ({
  getUsername,
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: 'spez' })),
  SessionUnavailableError: class extends Error {},
}))

const { createPost } = await import('@/app/actions/submit')
const { requireAuth } = await import('@/lib/auth/session')
const { forgetSentPosts } = await import('@/lib/actions/sent-posts')
const { sealUpload } = await import('@/lib/reddit/uploads')
const { RedditRateLimitError, RedditTimeoutError } = await import('@/lib/reddit/errors')

const form = (values: Record<string, string>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(values)) data.set(key, value)
  return data
}

const ok = { json: { errors: [], data: { id: 'new1', name: 't3_new1' } } }
let title = 0
/** A fresh title each time, so one test's post isn't taken for another's repeat. */
const post = (more: Record<string, string> = {}) =>
  form({ sr: 'pics', title: `Hello ${(title += 1)}`, ...more })

beforeEach(() => {
  redditFetch.mockReset().mockResolvedValue(ok)
  redirect.mockClear()
  refresh.mockClear()
  waitForPost.mockReset()
  getUsername.mockResolvedValue('spez')
  posted.scripted = true
})

describe('createPost', () => {
  it('sends a text post and answers with its address', async () => {
    const data = post({ text: 'Line one\r\nLine two', nsfw: 'on' })
    const state = await createPost(null, data)
    expect(state).toEqual({ ok: true, href: '/r/pics/comments/new1' })
    expect(redditFetch).toHaveBeenCalledExactlyOnceWith('/api/submit', {
      token: 'tok',
      method: 'POST',
      form: {
        api_type: 'json',
        sr: 'pics',
        kind: 'self',
        title: data.get('title'),
        text: 'Line one\nLine two',
        nsfw: true,
        spoiler: false,
        sendreplies: true,
        resubmit: false,
      },
    })
  })

  it('sends a link post', async () => {
    await createPost(null, post({ url: ' https://example.com/a ', spoiler: 'on' }))
    expect(redditFetch.mock.calls[0]![1]).toMatchObject({
      form: { kind: 'link', url: 'https://example.com/a', spoiler: true },
    })
  })

  it('redirects a plain form post to the new post', async () => {
    posted.scripted = false
    await createPost(null, post())
    expect(redirect).toHaveBeenCalledWith('/r/pics/comments/new1')
  })

  it('leaves a ready scripted post to the page load the form makes', async () => {
    await createPost(null, post())
    expect(refresh).not.toHaveBeenCalled()
  })

  it('refreshes visited pages while a media post is still processing', async () => {
    redditFetch.mockResolvedValueOnce({
      json: { errors: [], data: { websocket_url: 'wss://x.redditmedia.com/1' } },
    })
    waitForPost.mockResolvedValueOnce(null)
    const asset = await sealUpload({
      username: 'spez',
      kind: 'image',
      assetId: 'a1',
      url: 'https://bucket/a1',
    })
    const state = await createPost(null, post({ kind: 'media', asset }))
    expect(state).toEqual({
      ok: true,
      href: '/user/spez?tab=submitted',
      processing: true,
    })
    expect(refresh).toHaveBeenCalledOnce()
  })

  it.each([
    [{ sr: '' }, 'sr', /Choose a community/],
    [{ sr: 'a/b' }, 'sr', /Choose a community/],
    [{ title: '   ' }, 'title', /Add a title/],
    [{ title: 'x'.repeat(301) }, 'title', /300 characters/],
    [{ url: 'javascript:alert(1)' }, 'url', /starting with https/],
    [{ url: 'https://example.com', text: 'also' }, 'text', /not both/],
    [{ text: 'x'.repeat(40_001) }, 'text', /40,000/],
  ])(
    'refuses %o without asking Reddit, and keeps what was typed',
    async (values, field, message) => {
      const state = await createPost(null, post(values as Record<string, string>))
      const trimmed = Object.entries(values).map(([key, value]) => [key, String(value).trim()])
      expect(state).toMatchObject({ ok: false, field, values: Object.fromEntries(trimmed) })
      expect(state && !state.ok && state.error.message).toMatch(message)
      expect(redditFetch).not.toHaveBeenCalled()
    },
  )

  it.each([
    [['ALREADY_SUB', 'that link has already been submitted', 'url'], 'url'],
    [['NO_SELFS', "that community doesn't allow text posts", null], 'text'],
    [['SUBREDDIT_NOTALLOWED', "you aren't allowed to post there", 'sr'], 'sr'],
    [['SUBMIT_VALIDATION_TITLE_REQUIREMENT', 'title needs a tag', 'title'], 'title'],
    [['SOMETHING_NEW', 'some other reason', null], null],
  ])("shows Reddit's reason %o at its field", async (error, field) => {
    redditFetch.mockResolvedValue({ json: { errors: [error] } })
    const state = await createPost(null, post())
    expect(state).toMatchObject({ ok: false, field, error: { code: 'REDDIT' } })
    expect(state && !state.ok && state.error.message.toLowerCase()).toContain(error[1])
  })

  it('posts once for two presses at the same time, and once for a repeat after success', async () => {
    const data = post()
    const [first, second] = await Promise.all([createPost(null, data), createPost(null, data)])
    const third = await createPost(null, data)
    expect([second, third]).toEqual([first, first])
    expect(redditFetch).toHaveBeenCalledOnce()
  })

  it('sends the same post again once the first one is deleted', async () => {
    const data = post()
    await createPost(null, data)
    forgetSentPosts('spez')
    await createPost(null, data)
    expect(redditFetch).toHaveBeenCalledTimes(2)
  })

  it('posts once when the repeat arrives after the token was refreshed', async () => {
    const data = post()
    await createPost(null, data)
    vi.mocked(requireAuth).mockResolvedValue({ accessToken: 'tok-2', username: 'spez' } as never)
    await createPost(null, data)
    expect(redditFetch).toHaveBeenCalledOnce()
  })

  it('can be tried again after a refusal', async () => {
    const data = post()
    redditFetch.mockResolvedValueOnce({ json: { errors: [['RATELIMIT', 'wait', null]] } })
    await createPost(null, data)
    expect(await createPost(null, data)).toMatchObject({ ok: true })
  })

  it.each([
    [new RedditRateLimitError(30), /30s/],
    [new RedditTimeoutError(), /Reload to see whether it went through/],
  ])('reports %o and keeps what was typed', async (error, message) => {
    redditFetch.mockRejectedValueOnce(error)
    const state = await createPost(null, post({ text: 'kept' }))
    expect(state).toMatchObject({ ok: false, values: { text: 'kept' } })
    expect(state && !state.ok && state.error.message).toMatch(message)
  })

  it('keeps typed text when the session has ended', async () => {
    getUsername.mockResolvedValue(null)
    expect(await createPost(null, post({ text: 'kept' }))).toMatchObject({
      ok: false,
      error: { code: 'SIGNED_OUT' },
      values: { text: 'kept' },
    })
    expect(redirect).not.toHaveBeenCalled()
  })
})
