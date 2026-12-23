import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as MultisModule from '@/lib/reddit/multis'
import nextConfig from '@/next.config'

const createMulti = vi.fn(async (): Promise<unknown> => ({ name: 'news' }))
const deleteMultiCall = vi.fn(async (): Promise<void> => {})
vi.mock('@/lib/reddit/multis', async (importOriginal) => ({
  ...(await importOriginal<typeof MultisModule>()),
  createMulti,
  deleteMulti: deleteMultiCall,
}))
const redditFetch = vi.fn<(path: string, request: unknown) => Promise<unknown>>()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
const refresh = vi.fn()
vi.mock('next/cache', () => ({ refresh }))
// A plain form post, without the `next-action` header: the action redirects.
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT ${url}`)
})
vi.mock('next/navigation', () => ({
  redirect,
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && error.message.startsWith('NEXT_REDIRECT')) throw error
  },
}))
vi.mock('@/lib/auth/session', () => ({
  getUsername: vi.fn(async () => 'spez'),
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: 'spez' })),
  SessionUnavailableError: class extends Error {},
}))

const { createMultiForm, deleteMulti, deleteMultiForm } = await import('@/app/actions/multis')
const { createPost } = await import('@/app/actions/submit')
const { RedditApiError } = await import('@/lib/reddit/errors')

const form = (values: Record<string, string>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(values)) data.set(key, value)
  return data
}

const refused = () => new RedditApiError('refused', 400, 'SOMETHING')

function expectRefreshedThenRedirected(address: string) {
  expect(redirect).toHaveBeenCalledWith(address)
  expect(refresh).toHaveBeenCalled()
  expect(refresh.mock.invocationCallOrder[0]).toBeLessThan(redirect.mock.invocationCallOrder[0]!)
}

beforeEach(() => {
  refresh.mockClear()
  redirect.mockClear()
  redditFetch.mockReset()
})

describe('pages already visited', () => {
  it('are reused by the browser for 30 minutes', () => {
    expect(nextConfig.experimental?.staleTimes?.dynamic).toBe(1800)
  })
})

describe('creating a custom feed', () => {
  const values = { displayName: 'News', description: '' }

  it('drops the visited pages before it opens the feed', async () => {
    await expect(createMultiForm(null, form(values))).rejects.toThrow('NEXT_REDIRECT')
    expectRefreshedThenRedirected('/multis/news')
  })

  it('keeps them when Reddit refuses', async () => {
    createMulti.mockRejectedValueOnce(refused())
    expect(await createMultiForm(null, form(values))).toMatchObject({ ok: false })
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('deleting a custom feed', () => {
  it.each([
    ['from a plain form', () => deleteMulti(form({ name: 'news' }))],
    ['from the confirmation', () => deleteMultiForm(null, form({ name: 'news' }))],
  ])('drops the visited pages before it leaves, %s', async (_name, run) => {
    await expect(run()).rejects.toThrow('NEXT_REDIRECT')
    expectRefreshedThenRedirected('/multis')
  })

  it('keeps them when Reddit refuses', async () => {
    deleteMultiCall.mockRejectedValueOnce(refused())
    expect(await deleteMulti(form({ name: 'news' }))).toMatchObject({ ok: false })
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('creating a post', () => {
  it('drops the visited pages before it opens the post', async () => {
    redditFetch.mockResolvedValue({
      json: { errors: [], data: { id: 'new1', name: 't3_new1' } },
    })
    await expect(createPost(null, form({ sr: 'pics', title: 'Fresh fern' }))).rejects.toThrow(
      'NEXT_REDIRECT',
    )
    expectRefreshedThenRedirected('/r/pics/comments/new1')
  })

  it('keeps them when Reddit refuses', async () => {
    redditFetch.mockResolvedValue({
      json: { errors: [['NO_SELFS', 'no text posts here', null]] },
    })
    const state = await createPost(null, form({ sr: 'pics', title: 'Refused fern' }))
    expect(state).toMatchObject({ ok: false })
    expect(refresh).not.toHaveBeenCalled()
  })
})
