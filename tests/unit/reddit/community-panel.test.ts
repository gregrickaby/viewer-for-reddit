import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const redditFetch = vi.fn()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
const requireAuth = vi.fn(async () => ({ accessToken: 'tok', username: 'reader_one' }))
vi.mock('@/lib/auth/session', () => ({ requireAuth }))
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))

const { clearCommunityPanels, getCommunityPanel, getWidgetFlairs, PANEL_TTL_MS } =
  await import('@/lib/reddit/community-panel')
const { RedditForbiddenError, RedditNotFoundError, RedditApiError, RedditAuthError } =
  await import('@/lib/reddit/errors')
const { recordRateLimit, resetRateLimit } = await import('@/lib/reddit/rate-limit')

const T0 = 1_800_000_000_000

function fixture(name: string): Record<string, unknown> {
  const file = path.join(process.cwd(), 'tests/fixtures/reddit/sidebar', `${name}.json`)
  return JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
}

interface Replies {
  about?: Record<string, unknown>
  rules?: unknown
  widgets?: unknown
}

/** Answers each endpoint; an Error is thrown. */
function reddit({
  about = {},
  rules = fixture('rules'),
  widgets = fixture('widgets'),
}: Replies = {}) {
  redditFetch.mockImplementation(async (url: string) => {
    const base = fixture('about') as { data: Record<string, unknown> }
    const reply = url.endsWith('/about/rules')
      ? rules
      : url.endsWith('/api/widgets')
        ? widgets
        : { kind: 't5', data: { ...base.data, ...about } }
    if (reply instanceof Error) throw reply
    return reply
  })
}

function asReader(username: string) {
  requireAuth.mockResolvedValue({ accessToken: `tok-${username}`, username })
}

const paths = () => redditFetch.mock.calls.map(([url]) => url as string)

beforeEach(() => {
  redditFetch.mockReset()
  asReader('reader_one')
})
afterEach(() => {
  clearCommunityPanels()
  resetRateLimit()
})

describe('getCommunityPanel', () => {
  it('reads about, rules and widgets, and nothing per related community', async () => {
    reddit()
    const panel = await getCommunityPanel('ferngrowers', T0)
    expect(paths()).toEqual([
      '/r/ferngrowers/about',
      '/r/ferngrowers/about/rules',
      '/r/ferngrowers/api/widgets',
    ])
    expect(panel).toMatchObject({
      name: 'ferngrowers',
      title: 'Fern Growers: a made-up community',
      visibility: 'public',
      members: 12975514,
      createdUtc: 1221282054,
      subscribed: true,
    })
    expect(panel?.rules.map((rule) => rule.name)).toEqual(['Be kind', 'Ferns only'])
    expect(panel?.rules[0]?.description).toContain('href="/r/mossgrowers"')
    expect(panel?.rules[1]?.description).toBeNull()
  })

  it('maps each widget kind in sidebar order, and skips unknown, missing, menu and id-card ones', async () => {
    reddit()
    const panel = await getCommunityPanel('ferngrowers', T0)
    expect(panel?.widgets.map((widget) => widget.kind)).toEqual([
      'buttons',
      'text',
      'text',
      'rules',
      'communities',
      'images',
      'calendar',
      'flair',
      'moderators',
    ])
  })

  it('keeps only safe links and pictures, and no widget colors, CSS or per-reader fields', async () => {
    reddit()
    const panel = await getCommunityPanel('ferngrowers', T0)
    const [buttons, schedule] = panel!.widgets
    expect(buttons).toMatchObject({
      title: 'Community Bookmarks',
      buttons: [
        { text: 'Wiki', link: { href: 'https://www.reddit.com/r/ferngrowers/wiki/index' } },
        { text: 'Moss friends', link: { href: '/r/mossgrowers', internal: true } },
        { text: 'Trap', link: null },
        { text: 'Field guide', image: 'https://styles.redditmedia.com/t5_abc12/guide.png' },
      ],
    })
    const all = JSON.stringify(panel!.widgets)
    expect(all).not.toMatch(/javascript:|<script|display:none|evil\.example|isSubscribed/)
    // A post flair's own color is shown, so only the other widgets must hold none.
    const rest = JSON.stringify(panel!.widgets.filter((widget) => widget.kind !== 'flair'))
    expect(rest).not.toContain('#ff0000')
    expect(schedule).toMatchObject({ kind: 'text', title: 'Schedule' })
    const related = panel!.widgets.find((widget) => widget.kind === 'communities')
    expect(related?.communities.map((community) => community.name)).toEqual([
      'mossgrowers',
      'lichenfans',
      'fern_keeper',
    ])
    expect(related?.communities[2]?.href).toBe('/user/fern_keeper')
    const flair = panel!.widgets.find((widget) => widget.kind === 'flair')
    expect(flair?.flairs.map((entry) => entry.filter)).toEqual(['Help :sprout:', 'Show and tell'])
    expect(flair?.flairs.map((entry) => entry.parts)).toEqual([
      [{ kind: 'text', text: 'Help' }],
      [{ kind: 'text', text: 'Show and tell' }],
    ])
  })

  it('lists the bookmarks menu, after a Wiki the community has', async () => {
    reddit({
      about: { wiki_enabled: true },
      widgets: {
        items: {
          menu: {
            kind: 'menu',
            data: [
              {
                text: 'Free talk',
                url: 'https://www.reddit.com/r/ferngrowers/search/?q=a&sort=new',
              },
              { text: 'Trap', url: 'javascript:alert(1)' },
              {
                text: 'More',
                children: [{ text: 'Old', url: 'https://old.reddit.com/r/ferns/wiki' }],
              },
            ],
          },
        },
        layout: { topbar: { order: ['menu'] }, sidebar: { order: [] } },
      },
    })
    const panel = await getCommunityPanel('ferngrowers', T0)
    expect(panel?.widgets).toEqual([])
    expect(panel?.bookmarks).toEqual([
      {
        text: 'Wiki',
        link: { href: 'https://www.reddit.com/r/ferngrowers/wiki/', internal: false },
      },
      {
        text: 'Free talk',
        link: { href: '/r/ferngrowers/search?q=a&sort=new', internal: true },
      },
      {
        text: 'More',
        children: [
          { text: 'Old', link: { href: 'https://www.reddit.com/r/ferns/wiki', internal: false } },
        ],
      },
    ])
  })

  it('keeps a menu or button link to old.reddit.com outside for a community home or listing', async () => {
    const urls = [
      'https://old.reddit.com/r/ferns',
      'http://old.reddit.com/r/ferns/new/',
      'https://old.reddit.com/r/ferns/top?t=week',
      'https://old.reddit.com/r/ferns/comments/abc123/a_title/',
      'https://www.reddit.com/r/ferns',
    ]
    const items = {
      menu: { kind: 'menu', data: urls.map((url) => ({ text: url, url })) },
      buttons: { kind: 'button', buttons: [{ kind: 'text', text: 'Old', url: urls[0] }] },
    }
    const layout = { topbar: { order: ['menu'] }, sidebar: { order: ['buttons'] } }
    reddit({ widgets: { items, layout } })
    const panel = await getCommunityPanel('ferngrowers', T0)
    expect(panel?.bookmarks?.map((item) => ('link' in item ? item.link : null))).toEqual([
      { href: 'https://old.reddit.com/r/ferns', internal: false },
      { href: 'https://old.reddit.com/r/ferns/new/', internal: false },
      { href: 'https://old.reddit.com/r/ferns/top?t=week', internal: false },
      { href: '/r/ferns/comments/abc123/a_title', internal: true },
      { href: '/r/ferns', internal: true },
    ])
    expect(panel?.widgets).toMatchObject([
      { buttons: [{ link: { href: 'https://old.reddit.com/r/ferns', internal: false } }] },
    ])
  })

  it('keeps a flair’s own colors, emoji and raw text', async () => {
    reddit({
      widgets: {
        items: {
          flair: {
            kind: 'post-flair',
            order: ['a', 'b'],
            templates: {
              a: { text: ':sprout: Help', backgroundColor: '#ff0000', textColor: 'light' },
              b: { text: 'Plain', backgroundColor: 'red;}', textColor: 'dark' },
            },
          },
        },
        layout: { sidebar: { order: ['flair'] } },
      },
    })
    const widget = (await getCommunityPanel('ferngrowers', T0))?.widgets[0]
    expect(widget).toMatchObject({
      flairs: [
        {
          filter: ':sprout: Help',
          parts: [{ kind: 'text', text: 'Help' }],
          backgroundColor: '#ff0000',
          textColor: 'light',
        },
        { filter: 'Plain', backgroundColor: null },
      ],
    })
  })

  it('tolerates a malformed widget response', async () => {
    reddit({ widgets: { items: { a: null, b: { kind: 'textarea' } }, layout: 'no' } })
    expect((await getCommunityPanel('ferngrowers', T0))?.widgets).toEqual([])
    clearCommunityPanels()
    reddit({ widgets: 'nonsense' })
    expect((await getCommunityPanel('ferngrowers', T0))?.widgets).toEqual([])
  })

  it('shares a public community’s rules and widgets, and takes joined from each reader’s own read', async () => {
    reddit()
    await getCommunityPanel('ferngrowers', T0)
    redditFetch.mockClear()
    asReader('reader_two')
    reddit({ about: { user_is_subscriber: false } })
    const panel = await getCommunityPanel('FernGrowers', T0 + 60_000)
    expect(paths()).toEqual(['/r/FernGrowers/about'])
    expect(panel?.subscribed).toBe(false)
    expect(panel?.widgets).not.toEqual([])
  })

  it('reads again once the saved copy is old', async () => {
    reddit()
    await getCommunityPanel('ferngrowers', T0)
    redditFetch.mockClear()
    vi.useFakeTimers({ toFake: ['Date'] })
    // The reader's about is kept by the clock, for less time than the rules.
    vi.setSystemTime(Date.now() + PANEL_TTL_MS)
    await getCommunityPanel('ferngrowers', T0 + PANEL_TTL_MS)
    vi.useRealTimers()
    expect(paths()).toHaveLength(3)
  })

  it.each([
    ['a private community', { subreddit_type: 'private' }],
    ['a quarantined community', { quarantine: true }],
    ['a moderator’s read', { user_is_moderator: true }],
  ])('never gives another reader what was saved from %s', async (_, about) => {
    reddit({ about, rules: { rules: [{ short_name: 'Members only secret' }] } })
    await getCommunityPanel('ferngrowers', T0)
    // The same reader reuses their own copy, their about included.
    redditFetch.mockClear()
    await getCommunityPanel('ferngrowers', T0 + 1000)
    expect(paths()).toEqual([])
    // Another reader reads their own.
    redditFetch.mockClear()
    asReader('reader_two')
    reddit()
    const other = await getCommunityPanel('ferngrowers', T0 + 2000)
    expect(paths()).toHaveLength(3)
    expect(JSON.stringify(other)).not.toContain('Members only secret')
  })

  it('shows nothing to a reader Reddit refuses, even with a saved public copy', async () => {
    reddit()
    await getCommunityPanel('ferngrowers', T0)
    redditFetch.mockRejectedValue(new RedditForbiddenError('private'))
    asReader('reader_two')
    expect(await getCommunityPanel('ferngrowers', T0 + 1000)).toBeNull()
  })

  it.each([
    ['private', new RedditForbiddenError('private')],
    ['quarantined', new RedditForbiddenError('quarantined')],
    ['banned', new RedditForbiddenError('banned')],
    ['missing', new RedditNotFoundError()],
  ])('is nothing for a %s community', async (_, error) => {
    redditFetch.mockRejectedValue(error)
    expect(await getCommunityPanel('ferngrowers', T0)).toBeNull()
    expect(redditFetch).toHaveBeenCalledTimes(1)
  })

  it('goes without widgets on a 403, asks that reader once, and not on behalf of another', async () => {
    reddit({ widgets: new RedditForbiddenError('unknown') })
    const panel = await getCommunityPanel('ferngrowers', T0)
    expect(panel?.widgets).toEqual([])
    expect(panel?.rules).toHaveLength(2)
    redditFetch.mockClear()
    await getCommunityPanel('ferngrowers', T0 + 1000)
    expect(paths()).toEqual([])
    asReader('reader_two')
    reddit()
    expect((await getCommunityPanel('ferngrowers', T0 + 2000))?.widgets).not.toEqual([])
  })

  it.each([
    ['fails', new RedditApiError('boom', 500)],
    ['ends the session', new RedditAuthError()],
  ])('keeps the rest when a read %s, and tries again next time', async (_, error) => {
    reddit({ rules: error, widgets: error })
    const panel = await getCommunityPanel('ferngrowers', T0)
    expect(panel).toMatchObject({ rules: [], widgets: [], name: 'ferngrowers' })
    reddit()
    expect((await getCommunityPanel('ferngrowers', T0 + 1000))?.rules).toHaveLength(2)
  })

  it('makes no read while the reader’s budget is low', async () => {
    reddit()
    recordRateLimit(
      'tok-reader_one',
      new Headers({ 'x-ratelimit-remaining': '10', 'x-ratelimit-reset': '600' }),
    )
    expect(await getCommunityPanel('ferngrowers')).toBeNull()
    expect(redditFetch).not.toHaveBeenCalled()
  })

  it('reads only about for a person’s profile', async () => {
    reddit({ about: { display_name: 'u_fern_keeper', subreddit_type: 'user' } })
    const panel = await getCommunityPanel('u_fern_keeper', T0)
    expect(paths()).toEqual(['/r/u_fern_keeper/about'])
    expect(panel).toMatchObject({ name: 'fern_keeper', kind: 'user', rules: [], widgets: [] })
  })

  it('handles an NSFW community with no description or rules', async () => {
    reddit({
      about: { over18: true, public_description: '', public_description_html: null },
      rules: { rules: [] },
    })
    expect(await getCommunityPanel('ferngrowers', T0)).toMatchObject({
      nsfw: true,
      description: null,
      rules: [],
    })
  })

  it('drops widgets with nothing safe to show, and honors a calendar’s hidden fields', async () => {
    const items = {
      text: { kind: 'textarea', textHtml: '<script>x</script>' },
      buttons: { kind: 'button', buttons: [] },
      pictures: { kind: 'image', data: [{ url: 'https://evil.example/a.png' }] },
      near: { kind: 'community-list', data: [{ name: 'no such name!' }] },
      empty: { kind: 'calendar', data: [] },
      flair: { kind: 'post-flair', order: ['gone'], templates: {} },
      mods: { kind: 'moderators', mods: [{ name: '../x' }] },
      untitled: {
        kind: 'button',
        buttons: [{ kind: 'image', text: 'Guide', url: 'https://evil.example/b.png', width: 2 }],
      },
      cal: {
        kind: 'calendar',
        configuration: { showDescription: false, showLocation: false },
        data: [{ title: 'Swap', allDay: true, location: 'Here', description: 'There' }],
      },
    }
    reddit({ widgets: { items, layout: { sidebar: { order: Object.keys(items) } } } })
    expect((await getCommunityPanel('ferngrowers', T0))?.widgets).toEqual([
      {
        kind: 'buttons',
        title: '',
        description: null,
        buttons: [{ text: 'Guide', link: null, image: null, width: null, height: null }],
      },
      {
        kind: 'calendar',
        title: '',
        events: [
          { title: 'Swap', startUtc: null, allDay: true, location: null, description: null },
        ],
      },
    ])
  })
})

describe('getWidgetFlairs', () => {
  const widgets = {
    items: {
      flair: {
        kind: 'post-flair',
        order: ['tpl-1'],
        templates: {
          'tpl-1': { text: 'Highlight', backgroundColor: '#ffd635', textColor: 'dark' },
        },
      },
    },
    layout: { sidebar: { order: ['flair'] } },
  }
  const highlight = {
    templateId: 'tpl-1',
    filter: 'Highlight',
    backgroundColor: '#ffd635',
    textColor: 'dark',
  }

  it('shares the sidebar’s one read of the widgets, asked for at the same time', async () => {
    reddit({ widgets })
    const [flairs] = await Promise.all([
      getWidgetFlairs('ferngrowers', { read: true }),
      getCommunityPanel('ferngrowers'),
    ])
    expect(flairs).toMatchObject([highlight])
    expect(paths().filter((url) => url.endsWith('/api/widgets'))).toHaveLength(1)
  })

  it('asks Reddit nothing unless it is told to read', async () => {
    reddit({ widgets })
    expect(await getWidgetFlairs('ferngrowers')).toEqual([])
    expect(paths()).toEqual([])
    await getCommunityPanel('ferngrowers')
    redditFetch.mockClear()
    expect(await getWidgetFlairs('FernGrowers')).toMatchObject([highlight])
    expect(paths()).toEqual([])
  })

  it('has none for a name that isn’t one, or a community Reddit refuses', async () => {
    expect(await getWidgetFlairs('no such', { read: true })).toEqual([])
    reddit({ about: {} })
    redditFetch.mockRejectedValue(new RedditForbiddenError('private'))
    expect(await getWidgetFlairs('ferngrowers', { read: true })).toEqual([])
  })
})
