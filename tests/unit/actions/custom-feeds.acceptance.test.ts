import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as MultisModule from '@/lib/reddit/multis'

const createMulti = vi.fn(async (): Promise<unknown> => ({ name: 'news' }))
const updateMulti = vi.fn(async (): Promise<void> => {})

vi.mock('@/lib/reddit/multis', async (importOriginal) => ({
  ...(await importOriginal<typeof MultisModule>()),
  createMulti,
  updateMulti,
}))
vi.mock('@/lib/reddit/reads', () => ({ getSubreddit: vi.fn() }))
vi.mock('@/lib/reddit/people', () => ({ getProfile: vi.fn() }))
vi.mock('next/cache', () => ({ refresh: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`)
  }),
  unstable_rethrow: vi.fn((error: unknown) => {
    if (error instanceof Error && error.message.startsWith('NEXT_REDIRECT')) throw error
  }),
}))
vi.mock('@/lib/auth/session', () => ({
  SessionUnavailableError: class extends Error {},
  requireAuth: vi.fn(),
}))

const { createMultiForm, updateMultiForm } = await import('@/app/actions/multis')
const { RedditApiError } = await import('@/lib/reddit/errors')

const form = (values: Record<string, string>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(values)) data.set(key, value)
  return data
}

beforeEach(() => {
  createMulti.mockClear()
  updateMulti.mockClear()
})

describe('custom feed action messages', () => {
  it.each(['MULTI_EXISTS', 'MULTI_TOO_MANY', 'BAD_MULTI_NAME'])(
    'say "custom feed", never "multireddit", when Reddit answers %s',
    async (code) => {
      createMulti.mockRejectedValueOnce(new RedditApiError('refused', 400, code))
      const result = await createMultiForm(null, form({ displayName: 'News', description: '' }))
      expect(result).toMatchObject({ ok: false })
      const message = result && !result.ok ? result.error.message : ''
      expect(message).not.toMatch(/multireddit/i)
    },
  )

  it('says a duplicate name is a custom feed you already have', async () => {
    createMulti.mockRejectedValueOnce(new RedditApiError('conflict', 409, 'MULTI_EXISTS'))
    const result = await createMultiForm(null, form({ displayName: 'News', description: '' }))
    expect(result && !result.ok ? result.error.message : '').toMatch(/custom feed/i)
  })

  it('says the limit is on custom feeds', async () => {
    createMulti.mockRejectedValueOnce(new RedditApiError('too many', 400, 'MULTI_TOO_MANY'))
    const result = await createMultiForm(null, form({ displayName: 'News', description: '' }))
    expect(result && !result.ok ? result.error.message : '').toMatch(/custom feeds/i)
  })

  it('never says "multireddit" when an edit is invalid', async () => {
    for (const values of [
      { name: 'news', displayName: '', description: '', visibility: 'private' },
      { name: 'bad name!', displayName: 'News', description: '', visibility: 'private' },
    ]) {
      const result = await updateMultiForm(null, form(values))
      expect(result && !result.ok ? result.error.message : '').not.toMatch(/multireddit/i)
    }
  })
})
