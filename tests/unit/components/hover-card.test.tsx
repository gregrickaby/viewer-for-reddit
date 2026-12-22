import { describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

const getSettings = vi.fn(async () => ({ blurNsfw: true }))
vi.mock('@/lib/settings', () => ({ getSettings }))
vi.mock('@/app/actions/hover-card', () => ({ loadHoverCard: vi.fn() }))

const { HoverCardBody } = await import('@/components/hover-card/hover-card')
const { HoverCardRoot } = await import('@/components/hover-card/hover-card-root')

const NOW = 1_800_000_000_000

describe('HoverCardBody', () => {
  it('leaves out what a subreddit does not have', async () => {
    const out = await renderServer(
      <HoverCardBody
        blurNsfw={false}
        card={{
          kind: 'subreddit',
          subreddit: {
            name: 'tiny',
            title: '',
            description: null,
            subscribers: null,
            icon: null,
            nsfw: false,
          },
        }}
        now={NOW}
      />,
    )
    expect(out).toContain('r/tiny')
    expect(out).toContain('class="noPicture"')
    expect(out).not.toContain('members')
    expect(out).not.toContain('class="title"')
    expect(out).not.toContain('class="description')
  })

  it('marks and blurs an NSFW profile under the blur setting', async () => {
    const out = await renderServer(
      <HoverCardBody
        blurNsfw
        card={{
          kind: 'user',
          user: {
            name: 'night_owl',
            icon: 'https://styles.redditmedia.com/avatar.png',
            karma: { total: 1, post: 1, comment: 0 },
            createdUtc: NOW / 1000 - 3 * 24 * 60 * 60,
            nsfw: true,
          },
        }}
        now={NOW}
      />,
    )
    expect(out).toContain('>NSFW</span>')
    expect(out).toMatch(/<span class="blurred"><span [^>]*><img /)
    expect(out).toContain('1 karma')
    expect(out).toContain('Joined 3 days ago')
  })
})

describe('HoverCardRoot', () => {
  it('leaves the popover out of the server HTML, so pages without JavaScript have none', async () => {
    expect(await renderServer(<HoverCardRoot />)).not.toContain('hover-card')
  })

  it('starts the island over when the blur setting changes', async () => {
    const blurred = await HoverCardRoot()
    getSettings.mockResolvedValueOnce({ blurNsfw: false })
    const unblurred = await HoverCardRoot()
    expect(blurred.key).toBe('true')
    expect(unblurred.key).toBe('false')
  })
})
