import { beforeEach, describe, expect, it, vi } from 'vitest'

const redditFetch = vi.fn()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
vi.mock('@/lib/auth/session', () => ({
  SessionUnavailableError: class extends Error {},
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: 'me' })),
}))
vi.mock('next/cache', () => ({ refresh: vi.fn() }))
vi.mock('next/headers', () => ({ cookies: vi.fn(async () => ({ set: vi.fn() })) }))
vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`)
  }),
  unstable_rethrow: vi.fn(),
}))

const comments = await import('@/app/actions/comments')
const multis = await import('@/app/actions/multis')
const settings = await import('@/app/actions/settings')
const subscriptions = await import('@/app/actions/subscriptions')
const things = await import('@/app/actions/things')

const INVALID = { ok: false, error: { code: 'INVALID' } }

const actions: Record<string, (...args: never[]) => Promise<unknown>> = {
  postComment: comments.postComment,
  editComment: comments.editComment,
  deleteComment: comments.deleteComment,
  createMultiForm: (formData: unknown) => multis.createMultiForm(null, formData as FormData),
  updateMultiForm: (formData: unknown) => multis.updateMultiForm(null, formData as FormData),
  deleteMulti: multis.deleteMulti,
  deleteMultiForm: (formData: unknown) => multis.deleteMultiForm(null, formData as FormData),
  setMembership: multis.setMembership,
  addToMultiForm: (formData: unknown) => multis.addToMultiForm(null, formData as FormData),
  deleteCommentForm: (formData: unknown) => comments.deleteCommentForm(null, formData as FormData),
  setTheme: settings.setTheme,
  setBlurNsfw: settings.setBlurNsfw,
  setSubscription: subscriptions.setSubscription,
  vote: things.vote,
  setSaved: things.setSaved,
} as never

beforeEach(() => redditFetch.mockReset())

describe('form actions given something that is not FormData', () => {
  it.each(Object.keys(actions))('%s returns an invalid result and calls nothing', async (name) => {
    for (const input of [undefined, null, 'text', { get: () => 'x' }]) {
      const result = await (actions[name] as (input: unknown) => Promise<unknown>)(input)
      expect(result).toMatchObject(INVALID)
    }
    expect(redditFetch).not.toHaveBeenCalled()
  })
})

describe('form actions given a file in a text field', () => {
  const file = new File(['x'], 'x.txt')
  const form = (values: Record<string, string | File>) => {
    const data = new FormData()
    for (const [key, value] of Object.entries(values)) data.set(key, value)
    return data
  }

  it('does not post a comment whose text is a file', async () => {
    const result = await comments.postComment(form({ parent: 't3_abc', text: file }))
    expect(result).toMatchObject(INVALID)
    expect(redditFetch).not.toHaveBeenCalled()
  })

  it('does not edit a comment to a file', async () => {
    const result = await comments.editComment(form({ thing: 't1_abc', text: file }))
    expect(result).toMatchObject(INVALID)
    expect(redditFetch).not.toHaveBeenCalled()
  })

  it('does not create a multi named by a file', async () => {
    const result = await multis.createMultiForm(null, form({ displayName: file }))
    expect(result).toMatchObject(INVALID)
    expect(redditFetch).not.toHaveBeenCalled()
  })

  it('does not take a file as a multi description', async () => {
    await multis.updateMultiForm(
      null,
      form({ name: 'news', displayName: 'News', description: file, visibility: 'private' }),
    )
    expect(JSON.stringify(redditFetch.mock.calls)).not.toContain('object File')
  })
})
