import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

const redditFetch = vi.fn<(path: string, request: unknown) => Promise<unknown>>()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
vi.mock('@/lib/auth/session', () => ({
  SessionUnavailableError: class extends Error {},
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: 'me' })),
}))
const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT ${url}`)
})
vi.mock('next/navigation', () => ({ redirect, unstable_rethrow: vi.fn() }))

type Action = (data: FormData) => Promise<ActionResult<unknown>>
const things = (await import('@/app/actions/things')) as unknown as Record<string, Action>

const form = (values: Record<string, string>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(values)) data.set(key, value)
  return data
}

interface Sent {
  method?: string
  form?: Record<string, unknown>
}

/** What an action asked Reddit for, at `index`. */
function sent(index = 0): { path: string; request: Sent } {
  const [path, request] = redditFetch.mock.calls[index]!
  return { path, request: request as Sent }
}

// Reddit answers the `api_type=json` endpoints with this envelope; writes that expect `{}` accept it too.
const ok = { json: { errors: [] } }

beforeEach(() => redditFetch.mockReset())

describe('setHidden', () => {
  it('hides and unhides a post', async () => {
    expect(things.setHidden).toBeTypeOf('function')
    const setHidden = things.setHidden!
    redditFetch.mockResolvedValue(ok)

    expect(await setHidden(form({ id: 't3_abc', hidden: 'true' }))).toEqual({
      ok: true,
      data: { hidden: true },
    })
    expect(await setHidden(form({ id: 't3_abc', hidden: 'false' }))).toEqual({
      ok: true,
      data: { hidden: false },
    })

    expect(redditFetch.mock.calls.map(([path]) => path)).toEqual(['/api/hide', '/api/unhide'])
    for (const call of redditFetch.mock.calls) {
      expect(call[1]).toMatchObject({ method: 'POST', form: { id: 't3_abc' } })
    }
  })

  it.each([
    { id: 'nonsense', hidden: 'true' },
    { id: 't5_abc', hidden: 'true' },
    { id: 't1_abc', hidden: 'true' },
    { id: 't3_abc', hidden: 'yes' },
    { hidden: 'true' },
    { id: 't3_abc' },
  ])('rejects %o without calling Reddit', async (values) => {
    expect(things.setHidden).toBeTypeOf('function')
    expect(await things.setHidden!(form(values as Record<string, string>))).toMatchObject({
      ok: false,
      error: { code: 'INVALID' },
    })
    expect(redditFetch).not.toHaveBeenCalled()
  })
})

describe('setFollowed', () => {
  it('follows and unfollows a post', async () => {
    expect(things.setFollowed).toBeTypeOf('function')
    const setFollowed = things.setFollowed!
    redditFetch.mockResolvedValue(ok)

    expect(await setFollowed(form({ id: 't3_abc', followed: 'true' }))).toEqual({
      ok: true,
      data: { followed: true },
    })
    expect(await setFollowed(form({ id: 't3_abc', followed: 'false' }))).toEqual({
      ok: true,
      data: { followed: false },
    })

    for (const [index, follow] of [true, false].entries()) {
      const { path, request } = sent(index)
      expect(path).toBe('/api/follow_post')
      expect(request).toMatchObject({ method: 'POST', form: { fullname: 't3_abc' } })
      expect(String(request.form?.follow)).toBe(String(follow))
    }
  })

  it.each([
    { id: 'nonsense', followed: 'true' },
    { id: 't5_abc', followed: 'true' },
    { id: 't1_abc', followed: 'true' },
    { id: 't3_abc', followed: 'yes' },
    { followed: 'true' },
    { id: 't3_abc' },
  ])('rejects %o without calling Reddit', async (values) => {
    expect(things.setFollowed).toBeTypeOf('function')
    expect(await things.setFollowed!(form(values as Record<string, string>))).toMatchObject({
      ok: false,
      error: { code: 'INVALID' },
    })
    expect(redditFetch).not.toHaveBeenCalled()
  })
})

describe('report', () => {
  it('reports a post in one call, since Reddit hides a reported post itself', async () => {
    expect(things.report).toBeTypeOf('function')
    redditFetch.mockResolvedValue(ok)

    expect(await things.report!(form({ id: 't3_abc', reason: 'Spam' }))).toMatchObject({
      ok: true,
    })

    const calls = redditFetch.mock.calls
    expect(calls.map(([path]) => path)).toEqual(['/api/report'])
    expect(calls[0]![1]).toMatchObject({
      method: 'POST',
      form: { thing_id: 't3_abc', reason: 'Spam' },
    })
  })

  it.each([
    { id: 'nonsense', reason: 'Spam' },
    { id: 't5_abc', reason: 'Spam' },
    { id: 't3_abc' },
    { id: 't3_abc', reason: 'x'.repeat(101) },
    { reason: 'Spam' },
  ])('rejects %o without calling Reddit', async (values) => {
    expect(things.report).toBeTypeOf('function')
    expect(await things.report!(form(values as Record<string, string>))).toMatchObject({
      ok: false,
      error: { code: 'INVALID' },
    })
    expect(redditFetch).not.toHaveBeenCalled()
  })
})

describe('Reddit failures', () => {
  const RAW = 'the butler did it'

  it.each([
    ['setHidden', form({ id: 't3_abc', hidden: 'true' })],
    ['setFollowed', form({ id: 't3_abc', followed: 'true' })],
    ['report', form({ id: 't3_abc', reason: 'Spam' })],
  ] as const)(
    "%s returns ok false with a message that keeps Reddit's own words out",
    async (name, data) => {
      expect(things[name]).toBeTypeOf('function')
      const { RedditApiError } = await import('@/lib/reddit/errors')
      redditFetch.mockRejectedValueOnce(new RedditApiError(RAW, 500))

      const result = await things[name]!(data)
      expect(result.ok).toBe(false)
      expect(result.ok ? '' : result.error.message).not.toContain(RAW)
    },
  )
})

describe('the sign-in URL', () => {
  it('asks Reddit for the report permission', async () => {
    const { buildAuthorizeUrl } = await import('@/lib/auth/oauth')
    const scopes = buildAuthorizeUrl('state-123').searchParams.get('scope')?.split(' ') ?? []
    expect(scopes).toContain('report')
  })
})
