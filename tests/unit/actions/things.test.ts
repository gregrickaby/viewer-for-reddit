import { beforeEach, describe, expect, it, vi } from 'vitest'

const castVote = vi.fn(async () => {})
const saveThing = vi.fn(async () => {})
vi.mock('@/lib/reddit/writes', () => ({ castVote, saveThing }))
const redditFetch = vi.fn()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
vi.mock('@/lib/auth/session', () => ({
  SessionUnavailableError: class extends Error {},
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: 'me' })),
}))
const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT ${url}`)
})
vi.mock('next/navigation', () => ({ redirect, unstable_rethrow: vi.fn() }))

const { copyMarkdown, setSaved, vote } = await import('@/app/actions/things')
const { RedditAuthError, RedditRateLimitError } = await import('@/lib/reddit/errors')
const { sample } = await import('@/tests/helpers/fixtures')

const form = (values: Record<string, string>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(values)) data.set(key, value)
  return data
}

beforeEach(() => {
  castVote.mockClear()
  saveThing.mockClear()
  redditFetch.mockReset()
})

describe('vote', () => {
  it.each([
    [{ target: '1', current: '0' }, 1],
    [{ target: '-1', current: '1' }, -1],
    // Pressing the active arrow clears the vote.
    [{ target: '1', current: '1' }, 0],
    [{ target: '-1', current: '-1' }, 0],
  ])('%o → dir %d', async (values, likes) => {
    expect(await vote(form({ id: 't3_abc', ...values }))).toEqual({ ok: true, data: { likes } })
    expect(castVote).toHaveBeenCalledWith('t3_abc', likes)
  })

  it.each([
    { id: 't5_abc', target: '1', current: '0' },
    { id: 't3_abc', target: '0', current: '0' },
    { id: 't3_abc', target: '1', current: '2' },
    { id: 't3_abc', target: '1' },
    { id: 't3_abc', target: 'constructor', current: '0' },
    { id: 't3_abc', target: '__proto__', current: '0' },
    { id: 't3_abc', target: '1', current: 'constructor' },
    { id: 't3_abc', target: '1', current: '__proto__' },
    {},
  ])('rejects invalid input %o without calling Reddit', async (values) => {
    expect(await vote(form(values as Record<string, string>))).toMatchObject({
      ok: false,
      error: { code: 'INVALID' },
    })
    expect(castVote).not.toHaveBeenCalled()
  })

  it('reports Reddit failures as results', async () => {
    const { RedditApiError } = await import('@/lib/reddit/errors')
    castVote.mockRejectedValueOnce(new RedditApiError('archived', 400, 'TOO_OLD'))
    expect(await vote(form({ id: 't1_abc', target: '1', current: '0' }))).toEqual({
      ok: false,
      error: { code: 'REDDIT', message: 'This is archived and can no longer be changed.' },
    })
  })
})

describe('setSaved', () => {
  it('saves and unsaves', async () => {
    expect(await setSaved(form({ id: 't3_abc', saved: 'true' }))).toEqual({
      ok: true,
      data: { saved: true },
    })
    expect(await setSaved(form({ id: 't1_abc', saved: 'false' }))).toEqual({
      ok: true,
      data: { saved: false },
    })
    expect(saveThing.mock.calls).toEqual([
      ['t3_abc', true],
      ['t1_abc', false],
    ])
  })

  it('rejects invalid input', async () => {
    expect((await setSaved(form({ id: 't3_abc', saved: 'yes' }))).ok).toBe(false)
    expect((await setSaved(form({ saved: 'true' }))).ok).toBe(false)
    expect(saveThing).not.toHaveBeenCalled()
  })
})

describe('copyMarkdown', () => {
  const listing = (kind: string, items: unknown[]) => ({
    kind: 'Listing',
    data: { after: null, before: null, children: items.map((data) => ({ kind, data })) },
  })
  const link = () => sample('Link', (v) => v.id === '1wobl0m')
  const comment = (edit: (value: Record<string, unknown>) => void = () => {}) => {
    const value = sample('Comment', (v) => v.id === 'pbluwiq')
    edit(value)
    return value
  }
  const things = (...items: Array<[string, unknown]>) => ({
    kind: 'Listing',
    data: {
      after: null,
      before: null,
      children: items.map(([kind, data]) => ({ kind, data })),
    },
  })

  it('copies a post with one request', async () => {
    const post = link()
    redditFetch.mockResolvedValue(things(['t3', post]))
    const result = await copyMarkdown('t3_1wobl0m', null)

    expect(result).toMatchObject({ ok: true })
    expect(result.ok && result.data.markdown).toContain(`# ${String(post.title)}`)
    expect(redditFetch).toHaveBeenCalledTimes(1)
    expect(redditFetch).toHaveBeenCalledWith('/api/info', {
      token: 'tok',
      query: { id: 't3_1wobl0m' },
    })
  })

  it('ignores a post argument for a post', async () => {
    redditFetch.mockResolvedValue(things(['t3', link()]))
    await copyMarkdown('t3_1wobl0m', 't3_other')
    expect(redditFetch.mock.calls[0]![1].query).toEqual({ id: 't3_1wobl0m' })
  })

  it('copies a comment with its post in one request', async () => {
    const c = comment()
    redditFetch.mockResolvedValue(things(['t1', c], ['t3', link()]))
    const result = await copyMarkdown('t1_pbluwiq', 't3_1wobl0m')

    expect(result.ok && result.data.markdown).toContain(String(c.body))
    expect(result.ok && result.data.markdown).toContain(`"${String(link().title)}"`)
    expect(redditFetch).toHaveBeenCalledTimes(1)
    expect(redditFetch.mock.calls[0]![1].query).toEqual({ id: 't1_pbluwiq,t3_1wobl0m' })
  })

  it.each([
    ['t5_abc', null],
    ['nonsense', null],
    ['t1_pbluwiq', null],
    ['t1_pbluwiq', 't1_other'],
    ['t1_pbluwiq', 'garbage'],
    [42, null],
    ['t1_pbluwiq', 7],
  ])('rejects %j with post %j without calling Reddit', async (id, post) => {
    expect(await copyMarkdown(id as string, post as string | null)).toMatchObject({
      ok: false,
      error: { code: 'INVALID' },
    })
    expect(redditFetch).not.toHaveBeenCalled()
  })

  it('pairs a comment with the post its own link_id names', async () => {
    redditFetch.mockResolvedValue(
      things(['t1', comment()], ['t3', sample('Link', (v) => v.id !== '1wobl0m')]),
    )
    expect(await copyMarkdown('t1_pbluwiq', 't3_wrong')).toMatchObject({
      ok: false,
      error: { code: 'NOT_FOUND' },
    })
  })

  it.each([
    ['an empty listing', () => listing('t3', [])],
    ['a comment without its post', () => things(['t1', comment()])],
    [
      'a removed comment',
      () =>
        things(
          [
            't1',
            comment((v) => {
              v.body = '[removed]'
            }),
          ],
          ['t3', link()],
        ),
    ],
    [
      'a deleted comment',
      () =>
        things(
          [
            't1',
            comment((v) => {
              v.body = '[deleted]'
              v.author = '[deleted]'
            }),
          ],
          ['t3', link()],
        ),
    ],
  ])('reports %s as not found', async (_name, body) => {
    redditFetch.mockResolvedValue(body())
    expect(await copyMarkdown('t1_pbluwiq', 't3_1wobl0m')).toMatchObject({
      ok: false,
      error: { code: 'NOT_FOUND' },
    })
  })

  it('reports a removed post as not found', async () => {
    const removed = sample('Link', (v) => v.removed_by_category === 'content_takedown')
    redditFetch.mockResolvedValue(things(['t3', removed]))
    expect(await copyMarkdown(`t3_${String(removed.id)}`, null)).toMatchObject({
      ok: false,
      error: { code: 'NOT_FOUND' },
    })
  })

  it('signs out on 401 and reports rate limits', async () => {
    redditFetch.mockRejectedValueOnce(new RedditAuthError())
    await expect(copyMarkdown('t3_abc', null)).rejects.toThrow(
      'NEXT_REDIRECT /api/auth/signout?reason=expired',
    )

    redditFetch.mockRejectedValueOnce(new RedditRateLimitError(30))
    expect(await copyMarkdown('t3_abc', null)).toMatchObject({
      ok: false,
      error: { code: 'RATE_LIMITED' },
    })
  })
})
