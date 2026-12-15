import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { HoverCardData } from '@/lib/reddit/cards'
import { renderServer } from '@/tests/helpers/render-server'
import { html } from '@/tests/helpers/views'

const subredditCard: HoverCardData = {
  kind: 'subreddit',
  subreddit: {
    name: 'pics',
    title: 'Pictures and images',
    description: html('<p>A place for photos.</p>'),
    subscribers: 31_400_000,
    icon: 'https://styles.redditmedia.com/pics.png',
    nsfw: false,
  },
}
const getHoverCard = vi.fn<(kind: string, name: string) => Promise<HoverCardData>>(
  async () => subredditCard,
)
vi.mock('@/lib/reddit/cards', () => ({ getHoverCard }))
const getSettings = vi.fn(async () => ({ blurNsfw: true }))
vi.mock('@/lib/settings', () => ({ getSettings }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(), unstable_rethrow: vi.fn() }))
vi.mock('@/lib/auth/session', () => ({ SessionUnavailableError: class extends Error {} }))

const { loadHoverCard } = await import('@/app/actions/hover-card')
const { RedditForbiddenError, RedditNotFoundError, RedditRateLimitError } =
  await import('@/lib/reddit/errors')

async function rendered(input: unknown): Promise<string> {
  const result = await loadHoverCard(input)
  if (!result.ok) throw new Error(`expected success, got ${result.error.message}`)
  return renderServer(<>{result.data}</>)
}

beforeEach(() => vi.clearAllMocks())
afterEach(() => getHoverCard.mockImplementation(async () => subredditCard))

describe('loadHoverCard', () => {
  it('renders a subreddit card on the server', async () => {
    const markup = await rendered({ kind: 'subreddit', name: 'pics' })
    expect(getHoverCard).toHaveBeenCalledWith('subreddit', 'pics')
    expect(markup).toContain('r/pics')
    expect(markup).toContain('Pictures and images')
    expect(markup).toContain('31.4m members')
    expect(markup).toContain('A place for photos.')
    expect(markup).toMatch(/<img [^>]*src="https:\/\/styles.redditmedia.com\/pics.png"/)
  })

  it('renders a user card with karma and account age', async () => {
    getHoverCard.mockResolvedValue({
      kind: 'user',
      user: {
        name: 'spez',
        icon: null,
        karma: { total: 912_000, post: 1, comment: 1 },
        createdUtc: Date.now() / 1000 - 19.5 * 365 * 24 * 60 * 60,
        nsfw: false,
      },
    })
    const markup = await rendered({ kind: 'user', name: 'spez' })
    expect(getHoverCard).toHaveBeenCalledWith('user', 'spez')
    expect(markup).toContain('u/spez')
    expect(markup).toContain('912k karma')
    expect(markup).toContain('Joined 19y ago')
  })

  it('says a suspended account is suspended', async () => {
    getHoverCard.mockResolvedValue({ kind: 'suspended', name: 'gone_user' })
    const markup = await rendered({ kind: 'user', name: 'gone_user' })
    expect(markup).toContain('u/gone_user')
    expect(markup).toContain('This account has been suspended by Reddit.')
  })

  it('blurs an NSFW icon when the reader blurs NSFW media', async () => {
    getHoverCard.mockResolvedValue({
      ...subredditCard,
      subreddit: { ...subredditCard.subreddit, nsfw: true },
    })
    expect(await rendered({ kind: 'subreddit', name: 'pics' })).toMatch(
      /<img [^>]*class="[^"]*iconBlurred/,
    )
    getSettings.mockResolvedValueOnce({ blurNsfw: false })
    expect(await rendered({ kind: 'subreddit', name: 'pics' })).not.toContain('iconBlurred')
  })

  it.each([
    ['private', 'r/secret is private.'],
    ['banned', 'r/secret is banned.'],
    ['quarantined', 'r/secret is quarantined.'],
    ['unknown', 'Reddit won&#x27;t show r/secret.'],
  ] as const)('explains a %s subreddit in the card', async (reason, message) => {
    getHoverCard.mockRejectedValue(new RedditForbiddenError(reason))
    expect(await rendered({ kind: 'subreddit', name: 'secret' })).toContain(message)
  })

  it('explains a missing subreddit or user in the card', async () => {
    getHoverCard.mockRejectedValue(new RedditNotFoundError())
    expect(await rendered({ kind: 'subreddit', name: 'nope' })).toContain(
      'r/nope doesn&#x27;t exist or was banned.',
    )
    expect(await rendered({ kind: 'user', name: 'nobody' })).toContain(
      'u/nobody doesn&#x27;t exist or was deleted.',
    )
  })

  it('says previews are paused when the reader or the app is out of budget', async () => {
    getHoverCard.mockRejectedValue(new RedditRateLimitError(30))
    const result = await loadHoverCard({ kind: 'subreddit', name: 'pics' })
    expect(result).toEqual({
      ok: false,
      error: { code: 'RATE_LIMITED', message: 'Previews are paused. Try again in a minute.' },
    })
  })

  it.each([
    { kind: 'subreddit', name: 'a' },
    { kind: 'subreddit', name: '../api/v1/me' },
    { kind: 'user', name: 'no spaces' },
    { kind: 'user', name: 'ab' },
    { kind: 'multi', name: 'pics' },
    { kind: 'subreddit', name: 'x'.repeat(60) },
    null,
  ])('rejects %o without calling Reddit', async (input) => {
    const result = await loadHoverCard(input)
    expect(result.ok).toBe(false)
    expect(getHoverCard).not.toHaveBeenCalled()
  })
})
