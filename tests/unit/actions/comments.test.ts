import { beforeEach, describe, expect, it, vi } from 'vitest'

const submitComment = vi.fn(async () => ({ id: 'new1', postId: 'abc' }))
const editComment = vi.fn(async () => ({ postId: null, body: null }))
const deleteThing = vi.fn(async () => {})
const refresh = vi.fn()
const waitForComment = vi.fn(async () => {})
vi.mock('@/lib/reddit/thread', () => ({ waitForComment }))
const forgetSentPosts = vi.fn()
vi.mock('@/lib/actions/sent-posts', () => ({ forgetSentPosts }))
vi.mock('@/lib/reddit/writes', () => ({ submitComment, editComment, deleteThing }))
vi.mock('next/cache', () => ({ refresh }))
/** A scripted call names its action in a header; a plain form post has none. */
const posted = { scripted: true }
vi.mock('next/headers', () => ({
  headers: async () => new Headers(posted.scripted ? { 'next-action': 'abc' } : {}),
}))
const redirect = vi.fn()
vi.mock('next/navigation', () => ({ redirect, unstable_rethrow: vi.fn() }))
const getUsername = vi.fn(async (): Promise<string | null> => 'spez')
vi.mock('@/lib/auth/session', () => ({
  getUsername,
  SessionUnavailableError: class extends Error {},
}))

const actions = await import('@/app/actions/comments')
const { RedditApiError, RedditAuthError, RedditRateLimitError } =
  await import('@/lib/reddit/errors')

const form = (values: Record<string, string>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(values)) data.set(key, value)
  return data
}

beforeEach(() => {
  for (const mock of [submitComment, editComment, deleteThing, refresh, waitForComment])
    mock.mockClear()
})

describe('postComment', () => {
  it('posts trimmed text and re-renders the thread', async () => {
    expect(await actions.postComment(form({ parent: 't3_abc', text: '  Hi there  ' }))).toEqual({
      ok: true,
      data: { id: 'new1' },
    })
    expect(submitComment).toHaveBeenCalledWith('t3_abc', 'Hi there')
    expect(waitForComment).toHaveBeenCalledWith('abc', 'new1')
    expect(refresh).toHaveBeenCalledOnce()
  })

  it.each([
    [{ parent: 't5_abc', text: 'x' }, "That request wasn't valid."],
    [{ parent: 't1_abc', text: '   ' }, /Write something first/],
    [{ parent: 't1_abc', text: 'x'.repeat(10_001) }, /Write something first/],
  ])('rejects %o', async (values, message) => {
    const result = await actions.postComment(form(values))
    expect(result.ok).toBe(false)
    expect(!result.ok && result.error.message).toMatch(message)
    expect(submitComment).not.toHaveBeenCalled()
  })

  it("reports Reddit's reason without re-rendering", async () => {
    submitComment.mockRejectedValueOnce(new RedditApiError('locked', 200, 'THREAD_LOCKED'))
    expect(await actions.postComment(form({ parent: 't1_abc', text: 'x' }))).toEqual({
      ok: false,
      error: { code: 'REDDIT', message: 'This thread is locked.' },
    })
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('editComment and deleteThing', () => {
  it('edit your own comment', async () => {
    expect(await actions.editComment(form({ thing: 't1_abc', text: 'Fixed' }))).toEqual({
      ok: true,
      data: undefined,
    })
    expect(editComment).toHaveBeenCalledWith('t1_abc', 'Fixed')
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('re-renders an edit only once Reddit reads it back', async () => {
    editComment.mockResolvedValueOnce({ postId: 'p1', body: null } as never)
    await actions.editComment(form({ thing: 't1_abc', text: 'Fixed' }))
    expect(waitForComment).toHaveBeenCalledWith('p1', 'abc', { body: 'Fixed' })
  })

  it('delete your own comment', async () => {
    expect((await actions.deleteThing(form({ thing: 't1_abc', post: 'p1' }))).ok).toBe(true)
    expect(deleteThing).toHaveBeenCalledWith('t1_abc')
    expect(waitForComment).toHaveBeenCalledWith('p1', 'abc', 'deleted')
  })

  it('delete anyway when the permalink yielded no post id to poll', async () => {
    expect((await actions.deleteThing(form({ thing: 't1_abc', post: '' }))).ok).toBe(true)
    expect(deleteThing).toHaveBeenCalledWith('t1_abc')
    expect(waitForComment).not.toHaveBeenCalled()
  })

  it.each(['t3_abc', 't3_1xyz9'])(
    'delete your own post %s, with no thread to re-render',
    async (thing) => {
      expect(await actions.deleteThing(form({ thing }))).toEqual({ ok: true, data: undefined })
      expect(deleteThing).toHaveBeenCalledWith(thing)
      expect(waitForComment).not.toHaveBeenCalled()
      expect(refresh).not.toHaveBeenCalled()
    },
  )

  it('says how long to wait when Reddit rate-limits a post delete', async () => {
    deleteThing.mockRejectedValueOnce(new RedditRateLimitError(3))
    expect(await actions.deleteThing(form({ thing: 't3_abc' }))).toEqual({
      ok: false,
      error: { code: 'RATE_LIMITED', message: 'Reddit is rate-limiting us. Try again in 3s.' },
    })
  })

  it('signs out when a post delete meets an expired session, as a comment delete does', async () => {
    redirect.mockClear()
    deleteThing.mockRejectedValueOnce(new RedditAuthError())
    await actions.deleteThing(form({ thing: 't3_abc' }))
    expect(redirect).toHaveBeenCalledWith('/api/auth/signout?reason=expired')
  })

  it.each(['t5_abc', 't3_', 't3_abc/../x', 't2_abc'])('will not delete %s', async (thing) => {
    expect((await actions.deleteThing(form({ thing }))).ok).toBe(false)
    expect(deleteThing).not.toHaveBeenCalled()
  })

  it('reports a failed delete to the confirmation panel', async () => {
    deleteThing.mockRejectedValueOnce(new RedditRateLimitError(3))
    const result = await actions.deleteThing(form({ thing: 't1_abc', post: 'p1' }))
    expect(result.ok).toBe(false)
    expect(refresh).not.toHaveBeenCalled()
  })

  it('reject forms with missing fields', async () => {
    const empty = new FormData()
    for (const action of [actions.postComment, actions.editComment, actions.deleteThing]) {
      expect((await action(empty)).ok).toBe(false)
    }
    expect((await actions.postComment(form({ parent: 't3_abc' }))).ok).toBe(false)
  })

  it('reject posts, bad ids, and empty edits', async () => {
    expect((await actions.editComment(form({ thing: 't3_abc', text: 'x' }))).ok).toBe(false)
    expect((await actions.editComment(form({ thing: 't1_abc', text: '' }))).ok).toBe(false)
    expect((await actions.deleteThing(form({ thing: 'abc' }))).ok).toBe(false)
    expect(editComment).not.toHaveBeenCalled()
    expect(deleteThing).not.toHaveBeenCalled()
  })
})

describe('a comment write with an expired session', () => {
  const ended = {
    ok: false,
    error: { code: 'SIGNED_OUT', message: 'Reddit needs you to sign in again.' },
  }
  const writes = [
    ['postComment', () => actions.postComment(form({ parent: 't3_abc', text: 'x' }))],
    ['editComment', () => actions.editComment(form({ thing: 't1_abc', text: 'x' }))],
  ] as const

  it.each(writes)('%s answers instead of leaving the page, with no session', async (_, send) => {
    getUsername.mockResolvedValueOnce(null)
    expect(await send()).toEqual(ended)
    expect(submitComment).not.toHaveBeenCalled()
    expect(editComment).not.toHaveBeenCalled()
    expect(redirect).not.toHaveBeenCalled()
  })

  it.each(writes)('%s answers instead of signing out when Reddit says 401', async (name, send) => {
    const write = name === 'postComment' ? submitComment : editComment
    write.mockRejectedValueOnce(new RedditAuthError())
    expect(await send()).toEqual(ended)
    expect(redirect).not.toHaveBeenCalled()
  })
})

describe('a form posted without script, with no session', () => {
  beforeEach(() => {
    posted.scripted = false
    redirect.mockClear()
    return () => void (posted.scripted = true)
  })

  it('signs out, since a result would be thrown away', async () => {
    getUsername.mockResolvedValueOnce(null)
    await actions.postComment(form({ parent: 't3_abc', text: 'Hi' }))
    getUsername.mockResolvedValueOnce(null)
    await actions.editComment(form({ thing: 't1_abc', text: 'Hi' }))
    expect(redirect.mock.calls).toEqual([
      ['/api/auth/signout?reason=expired'],
      ['/api/auth/signout?reason=expired'],
    ])
  })

  it('signs out when Reddit rejects the session too', async () => {
    submitComment.mockRejectedValueOnce(new RedditAuthError())
    await actions.postComment(form({ parent: 't3_abc', text: 'Hi' }))
    expect(redirect).toHaveBeenCalledWith('/api/auth/signout?reason=expired')
  })
})

describe('a form post, which sends newlines as CRLF', () => {
  it('counts each newline once, as the text box does', async () => {
    const typed = `${'x'.repeat(9_980)}${'\r\ny'.repeat(10)}`
    expect((await actions.postComment(form({ parent: 't3_abc', text: typed }))).ok).toBe(true)
    expect(submitComment).toHaveBeenCalledWith('t3_abc', typed.replaceAll('\r\n', '\n'))
  })
})

describe("an edit's saved text", () => {
  it('goes back to the page, which may still read the old one', async () => {
    editComment.mockResolvedValueOnce({ postId: 'p1', body: '<p>Fixed</p>' } as never)
    expect(await actions.editComment(form({ thing: 't1_abc', text: 'Fixed' }))).toEqual({
      ok: true,
      data: { body: '<p>Fixed</p>' },
    })
  })
})

describe('deleting a post', () => {
  it('forgets what its writer sent, so the same post can be sent again', async () => {
    forgetSentPosts.mockClear()
    await actions.deleteThing(form({ thing: 't1_abc' }))
    expect(forgetSentPosts).not.toHaveBeenCalled()
    await actions.deleteThing(form({ thing: 't3_abc' }))
    expect(forgetSentPosts).toHaveBeenCalledWith('spez')
  })
})
