import { beforeEach, describe, expect, it, vi } from 'vitest'

import { sample } from '@/tests/helpers/fixtures'
import { renderServer } from '@/tests/helpers/render-server'

const redditFetch = vi.fn()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
vi.mock('@/lib/auth/session', () => ({
  SessionUnavailableError: class extends Error {},
  getUsername: vi.fn(async () => 'fixture_user'),
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: 'fixture_user' })),
}))
vi.mock('@/lib/settings', () => ({ getSettings: vi.fn(async () => ({ blurNsfw: false })) }))
vi.mock('@/app/actions/things', () => ({ vote: vi.fn(), setSaved: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(), unstable_rethrow: vi.fn() }))

const { pollPostMedia } = await import('@/app/actions/thread-live')
const { getUsername } = await import('@/lib/auth/session')

const src = 'https://preview.redd.it/a.jpg'
const picture = {
  status: 'valid',
  e: 'Image',
  m: 'image/jpg',
  s: { u: src, x: 640, y: 480 },
  p: [],
}

const answer = (overrides: Record<string, unknown>) =>
  redditFetch.mockResolvedValue({
    kind: 'Listing',
    data: {
      after: null,
      before: null,
      children: [
        {
          kind: 't3',
          data: {
            ...sample('Link', (v) => v.is_self === true && !v.removed_by_category),
            is_self: false,
            selftext: '',
            selftext_html: null,
            preview: undefined,
            post_hint: undefined,
            crosspost_parent_list: [],
            created_utc: Math.floor(Date.now() / 1000) - 60,
            domain: 'reddit.com',
            url: 'https://www.reddit.com/gallery/abc123',
            url_overridden_by_dest: 'https://www.reddit.com/gallery/abc123',
            is_gallery: true,
            gallery_data: { items: [{ media_id: 'a' }, { media_id: 'b' }] },
            media_metadata: undefined,
            ...overrides,
          },
        },
      ],
    },
  })

beforeEach(() => redditFetch.mockReset())

describe('pollPostMedia', () => {
  it('reads the post once, and says it is still processing', async () => {
    answer({})
    await expect(pollPostMedia({ id: 'abc123' })).resolves.toEqual({
      ok: true,
      data: { node: null, pending: true },
    })
    expect(redditFetch).toHaveBeenCalledTimes(1)
    expect(redditFetch).toHaveBeenCalledWith('/api/info', {
      token: 'tok',
      query: { id: 't3_abc123' },
    })
  })

  it('draws the media once it is ready', async () => {
    answer({ media_metadata: { a: picture, b: picture } })
    const result = await pollPostMedia({ id: 'abc123' })
    if (!result.ok) throw new Error('expected success')
    expect(result.data.pending).toBe(false)
    expect(await renderServer(<>{result.data.node}</>)).toContain(src)
  })

  it.each([
    ['failed', { media_metadata: { a: { status: 'failed' }, b: { status: 'failed' } } }],
    ['old', { created_utc: 1_700_000_000 }],
  ])('gives up on a post that %s', async (_, overrides) => {
    answer(overrides)
    await expect(pollPostMedia({ id: 'abc123' })).resolves.toEqual({
      ok: true,
      data: { node: null, pending: false },
    })
  })

  it('says the post is gone when Reddit has none', async () => {
    redditFetch.mockResolvedValue({
      kind: 'Listing',
      data: { after: null, before: null, children: [] },
    })
    const result = await pollPostMedia({ id: 'abc123' })
    expect(result).toMatchObject({ ok: false })
  })

  it('asks Reddit nothing once the session has ended', async () => {
    vi.mocked(getUsername).mockResolvedValueOnce(null)
    await expect(pollPostMedia({ id: 'abc123' })).resolves.toMatchObject({
      ok: false,
      error: { code: 'SIGNED_OUT' },
    })
    expect(redditFetch).not.toHaveBeenCalled()
  })

  it('turns away an id that is not one', async () => {
    const result = await pollPostMedia({ id: '../me' })
    expect(result.ok).toBe(false)
    expect(redditFetch).not.toHaveBeenCalled()
  })
})
