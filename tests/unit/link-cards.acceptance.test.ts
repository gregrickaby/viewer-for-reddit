import { NextRequest } from 'next/server'
import { createElement, type ReactElement, type ReactNode } from 'react'
import { Window } from 'happy-dom'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  sealAccess,
  sealRefresh,
  unsealAccess,
} from '@/lib/auth/cookies'
import { compactNumber } from '@/lib/format'
import { PRIVATE_PREFIXES, SHARE_IMAGE, SITE } from '@/lib/site'
import { proxy } from '@/proxy'
import { fakeCookieJar } from '@/tests/helpers/cookie-jar'
import { sample, type Sample } from '@/tests/helpers/fixtures'
import { renderServer } from '@/tests/helpers/render-server'

interface Drawn {
  element: ReactElement
  options: { width?: number; height?: number }
}

const drawn = vi.hoisted(() => [] as unknown[])
const jar = vi.hoisted(() => ({ current: undefined as unknown }))

vi.mock('next/og', () => ({
  ImageResponse: class extends Response {
    constructor(element: unknown, options: unknown = {}) {
      super('png', { headers: { 'Content-Type': 'image/png' } })
      drawn.push({ element, options })
    }
  },
}))
vi.mock('next/headers', () => ({
  cookies: async () => jar.current,
  headers: async () => new Headers(),
}))
// The landing screen asks who is reading, to tell the reader's other tabs.
vi.mock('@/lib/auth/session', () => ({ getUsername: vi.fn(async () => null) }))

const ORIGIN = 'https://localhost:3000'
const ID = 'abc123'
const POST_PATH = `/r/pics/comments/${ID}/slug`
const COMMUNITY = 'CardTestCommunity'
const TITLE = 'Zebra crossing at dawn'
const SCORE = 12_345
const COMMENTS = 6789
const CARD_TITLE = `From the ${COMMUNITY} community on Reddit: ${TITLE}`
/** In every address and every byte of the post's own picture, and nowhere else. */
const PICTURE = 'postpic'

// A 1x1 PNG, with a mark after its end that tells the pictures apart.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

/* Posts */

const picture = (name: string) => `https://preview.redd.it/${name}.png?auto=webp&s=1`

function post(base: Sample, changes: Sample = {}): Sample {
  return {
    ...base,
    id: ID,
    name: `t3_${ID}`,
    subreddit: COMMUNITY,
    subreddit_name_prefixed: `r/${COMMUNITY}`,
    permalink: `/r/${COMMUNITY}/comments/${ID}/slug/`,
    title: TITLE,
    author: 'someone',
    score: SCORE,
    ups: SCORE,
    hide_score: false,
    num_comments: COMMENTS,
    over_18: false,
    spoiler: false,
    quarantine: false,
    subreddit_type: 'public',
    removed_by_category: null,
    crosspost_parent_list: undefined,
    sr_detail: {
      community_icon: 'https://styles.redditmedia.com/communityicon.png',
      over_18: false,
    },
    ...changes,
  }
}

const pictureFields = {
  thumbnail: picture(`${PICTURE}-thumb`),
  preview: {
    enabled: true,
    images: [
      {
        id: PICTURE,
        source: { url: picture(PICTURE), width: 1050, height: 1324 },
        resolutions: [{ url: picture(`${PICTURE}-640`), width: 640, height: 807 }],
        variants: {},
      },
    ],
  },
}

const picturePost = (changes: Sample = {}) =>
  post(
    sample('Link', (link) => link.post_hint === 'image' && link.over_18 === false),
    {
      ...pictureFields,
      url: `https://i.redd.it/${PICTURE}.png`,
      url_overridden_by_dest: `https://i.redd.it/${PICTURE}.png`,
      ...changes,
    },
  )

const videoPost = () =>
  post(
    sample('Link', (link) => link.is_video === true && link.over_18 === false),
    pictureFields,
  )

const textPost = () =>
  post(
    sample('Link', (link) => link.is_self === true),
    { thumbnail: 'self', preview: undefined, media: null, secure_media: null },
  )

/* Reddit */

const MEDIA_HOST = /\.(?:redd\.it|redditmedia\.com|redditstatic\.com)$/

interface Call {
  url: URL
  headers: Headers
  body: string
  redirect: RequestRedirect
}

interface Reddit {
  calls: Call[]
  /** The post ids read, in order. */
  reads(): string[]
  tokenRequests(): Call[]
}

const json = (body: unknown, status = 200) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'x-ratelimit-remaining': '999',
      'x-ratelimit-reset': '600',
    },
  })

const listing = (children: unknown[]) => ({
  kind: 'Listing',
  data: { after: null, before: null, dist: children.length, children },
})

const found = (link: Sample, id: string) =>
  json([listing([{ kind: 't3', data: { ...link, id, name: `t3_${id}` } }]), listing([])])

function reddit(
  answers: {
    link?: Sample
    read?: (id: string, signal: AbortSignal) => Response | Promise<Response>
    token?: () => Response
  } = {},
): Reddit {
  const calls: Call[] = []
  const link = answers.link ?? picturePost()
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    calls.push({
      url,
      headers: request.headers,
      body: await request.text(),
      redirect: request.redirect,
    })
    if (url.hostname === 'www.reddit.test' && url.pathname === '/api/v1/access_token') {
      return (
        answers.token?.() ??
        json({ access_token: 'app-token', token_type: 'bearer', expires_in: 86_400, scope: '*' })
      )
    }
    const id = /^\/comments\/([^/]+?)(?:\.json)?$/.exec(url.pathname)?.[1]
    if (url.hostname === 'oauth.reddit.test' && id) {
      return answers.read?.(id, init?.signal ?? request.signal) ?? found(link, id)
    }
    if (MEDIA_HOST.test(url.hostname)) {
      const bytes = Buffer.concat([PNG, Buffer.from(url.pathname)])
      return new Response(bytes, {
        headers: { 'Content-Type': 'image/png', 'Content-Length': String(bytes.length) },
      })
    }
    return new Response('not found', { status: 404 })
  })
  return {
    calls,
    reads: () =>
      calls
        .filter(({ url }) => url.hostname === 'oauth.reddit.test')
        .map(({ url }) => url.pathname.split('/')[2]!.replace(/\.json$/, '')),
    tokenRequests: () => calls.filter(({ url }) => url.pathname === '/api/v1/access_token'),
  }
}

/* The app, loaded fresh in each test */

interface Metadata {
  title?: unknown
  robots?: unknown
  openGraph?: { title?: unknown; siteName?: unknown; images?: unknown }
  twitter?: { card?: unknown; title?: unknown; images?: unknown }
}

interface PageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string>>
}

async function sharedPage() {
  return (await import('@/app/(public)/shared-post/[id]/page')) as unknown as {
    default: (props: PageProps) => ReactNode
    generateMetadata: (props: PageProps) => Promise<Metadata>
  }
}

const pageProps = (id: string, next: string): PageProps => ({
  params: Promise.resolve({ id }),
  searchParams: Promise.resolve({ next }),
})

async function metadataFor(id = ID, next = POST_PATH): Promise<Metadata> {
  const { generateMetadata } = await sharedPage()
  return generateMetadata(pageProps(id, next))
}

async function cardRoute(id = ID, shape?: 'wide', cookie = '') {
  const { GET } = (await import('@/app/api/card/[id]/route')) as unknown as {
    GET: (request: NextRequest, context: { params: Promise<{ id: string }> }) => Promise<Response>
  }
  const url = new URL(`/api/card/${encodeURIComponent(id)}`, ORIGIN)
  if (shape) url.searchParams.set('shape', shape)
  return GET(new NextRequest(url, { headers: cookie ? { cookie } : {} }), {
    params: Promise.resolve({ id }),
  })
}

/** The card drawn for `id`: its size, its markup with embedded pictures decoded, and its text. */
async function card(id = ID, shape?: 'wide') {
  drawn.length = 0
  const response = await cardRoute(id, shape)
  expect(response.status).toBe(200)
  expect(drawn).toHaveLength(1)
  const { element, options } = drawn[0] as Drawn
  const markup = renderToStaticMarkup(element)
  const embedded = [...markup.matchAll(/data:[^,"')]*;base64,([A-Za-z0-9+/=]+)/g)].map((match) =>
    Buffer.from(match[1]!, 'base64').toString('latin1'),
  )
  // Every picture is embedded: the image drawer is given no address to fetch.
  expect(markup).not.toMatch(/redd\.it/)
  const document = new new Window().DOMParser().parseFromString(markup, 'text/html')
  return {
    options,
    markup,
    pictures: embedded.join('\n'),
    everything: [markup, ...embedded].join('\n'),
    text: document.body.textContent,
  }
}

/** Metadata images, however they are written, as addresses on this site. */
function imageUrls(images: unknown): URL[] {
  return [images]
    .flat()
    .filter(Boolean)
    .map((image) => {
      const url =
        typeof image === 'string' || image instanceof URL ? image : (image as { url: string }).url
      return new URL(url, ORIGIN)
    })
}

function expectPostCard(metadata: Metadata, id = ID) {
  expect(metadata.openGraph?.title).toBe(CARD_TITLE)
  expect(metadata.openGraph?.siteName).toBe(SITE.name)
  expect(metadata.twitter?.title).toBe(CARD_TITLE)
  expect(metadata.twitter?.card).toBe('summary_large_image')
  const [square] = imageUrls(metadata.openGraph?.images)
  const [wide] = imageUrls(metadata.twitter?.images)
  expect(square?.pathname).toBe(`/api/card/${id}`)
  expect(square?.searchParams.get('shape')).not.toBe('wide')
  expect(wide?.pathname).toBe(`/api/card/${id}`)
  expect(wide?.searchParams.get('shape')).toBe('wide')
}

const expectNoIndex = (metadata: Metadata) =>
  expect(JSON.stringify(metadata.robots)).toMatch(/noindex|"index":false/)

function expectGeneralCard(metadata: Metadata) {
  expectNoIndex(metadata)
  expect(metadata.openGraph?.images).toEqual([SHARE_IMAGE])
  expect(metadata.twitter?.images).toEqual([SHARE_IMAGE])
  const written = JSON.stringify(metadata)
  expect(written).not.toContain(TITLE)
  expect(written).not.toContain(COMMUNITY)
}

function expectCounts(text: string) {
  expect(text).toContain(COMMUNITY)
  expect(text).toContain(compactNumber(SCORE))
  expect(text).toContain(compactNumber(COMMENTS))
}

const SHAPES = [undefined, 'wide'] as const

const PLAY = /data-testid="play"|aria-label="[^"]*play[^"]*"/i

beforeEach(() => {
  vi.resetModules()
  // What `lib/reddit/process-map.ts` keeps for the whole process.
  delete (globalThis as Record<symbol, unknown>)[Symbol.for('reddit-viewer.state')]
  drawn.length = 0
  jar.current = fakeCookieJar()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('a signed-out post link', () => {
  const get = (path: string, cookie = '') =>
    proxy(new NextRequest(new URL(path, ORIGIN), { headers: cookie ? { cookie } : {} }))
  const landing = (next: string) => `/?${new URLSearchParams({ next })}`
  const rewrittenTo = (response: Response) => {
    const to = response.headers.get('x-middleware-rewrite')
    return to === null ? null : new URL(to)
  }

  it('is still sent to the landing page with the post as next', async () => {
    const response = await get(POST_PATH)
    const location = new URL(response.headers.get('location')!)
    expect(location.pathname).toBe('/')
    expect(location.searchParams.get('next')).toBe(POST_PATH)
  })

  it.each([POST_PATH, `${POST_PATH}/def456`])(
    "is answered at the landing address by the post's own page: %s",
    async (next) => {
      const to = rewrittenTo(await get(landing(next)))
      expect(to?.pathname).toBe(`/shared-post/${ID}`)
      expect(to?.searchParams.get('next')).toBe(next)
    },
  )

  it.each(['/', landing('/home')])('leaves %s as it is', async (path) => {
    expect(rewrittenTo(await get(path))).toBeNull()
  })

  it.each([`/api/card/${ID}`, `/api/card/${ID}?shape=wide`])(
    'can load the card image at %s',
    async (path) => {
      expect((await get(path)).headers.get('location')).toBeNull()
    },
  )

  it('still sends a signed-in reader home', async () => {
    const access = await sealAccess({ accessToken: 'a', expiresAt: Date.now() + 3_600_000 })
    const refresh = await sealRefresh({ v: 1, refreshToken: 'r', username: 'spez', scope: 'read' })
    expect(await unsealAccess(access)).not.toBeNull()
    const response = await get(
      landing(POST_PATH),
      `${ACCESS_COOKIE}=${access}; ${REFRESH_COOKIE}=${refresh}`,
    )
    expect(new URL(response.headers.get('location')!).pathname).toBe('/home')
  })
})

describe('robots.txt for preview bots', () => {
  const groupsFor = async (agent: string) => {
    const { default: robots } = await import('@/app/robots')
    return [robots().rules]
      .flat()
      .filter((rule) => [rule.userAgent].flat().includes(agent))
      .map((rule) => ({
        allow: [rule.allow ?? []].flat(),
        disallow: [rule.disallow ?? []].flat(),
      }))
  }

  it.each([
    'Slackbot',
    'Twitterbot',
    'facebookexternalhit',
    'LinkedInBot',
    'Discordbot',
    'WhatsApp',
  ])('lets %s read posts and card images, and nothing else private', async (agent) => {
    const groups = await groupsFor(agent)
    expect(groups).toHaveLength(1)
    expect(groups[0]!.allow).toEqual(expect.arrayContaining(['/r/*/comments/', '/api/card/']))
    // The longer `allow` wins over `/r/` and `/api/`, which keep the rest of them closed.
    expect(groups[0]!.disallow).toEqual(expect.arrayContaining([...PRIVATE_PREFIXES]))
  })

  it('keeps every other crawler out of posts', async () => {
    const [group] = await groupsFor('*')
    expect(group?.disallow).toContain('/r/')
    expect(group?.allow).not.toContain('/r/*/comments/')
  })
})

describe("a shared post's card", () => {
  it('shows a public post with its community, votes, comments and picture', async () => {
    reddit()
    const metadata = await metadataFor()
    expectPostCard(metadata)
    expectNoIndex(metadata)

    const square = await card()
    expect(square.options.width).toBe(square.options.height)
    expectCounts(square.text)
    expect(square.pictures).toContain(PICTURE)
    expect(square.markup).not.toMatch(PLAY)

    const wide = await card(ID, 'wide')
    expect(wide.options).toMatchObject({ width: 1200, height: 630 })
    expectCounts(wide.text)
    expect(wide.pictures).toContain(PICTURE)
  })

  it('puts a play button on a video', async () => {
    reddit({ link: videoPost() })
    for (const shape of SHAPES) {
      const drawnCard = await card(ID, shape)
      expect(drawnCard.markup).toMatch(PLAY)
      expect(drawnCard.pictures).toContain(PICTURE)
    }
  })

  it('writes the title on the card of a post with no picture', async () => {
    reddit({ link: textPost() })
    expectPostCard(await metadataFor())
    for (const shape of SHAPES) {
      const drawnCard = await card(ID, shape)
      expectCounts(drawnCard.text)
      expect(drawnCard.text).toContain(TITLE)
      expect(drawnCard.everything).not.toContain(PICTURE)
      expect(drawnCard.markup).not.toMatch(PLAY)
    }
  })

  it('names a spoiler without showing its picture', async () => {
    reddit({ link: picturePost({ spoiler: true }) })
    const metadata = await metadataFor()
    expectPostCard(metadata)
    expect(JSON.stringify(metadata)).not.toContain(PICTURE)
    for (const shape of SHAPES) {
      const drawnCard = await card(ID, shape)
      expect(drawnCard.text).toContain(COMMUNITY)
      expect(drawnCard.text).toContain(TITLE)
      expect(drawnCard.everything).not.toContain(PICTURE)
    }
  })

  it('downloads pictures without following redirects', async () => {
    const mock = reddit()
    await card()
    const downloads = mock.calls.filter(({ url }) => MEDIA_HOST.test(url.hostname))
    expect(downloads.length).toBeGreaterThan(0)
    for (const download of downloads) expect(download.redirect).not.toBe('follow')
  })

  it("never fetches a picture from a host that isn't Reddit's", async () => {
    const elsewhere = `https://evil.example/${PICTURE}.png`
    const mock = reddit({
      link: picturePost({
        url: elsewhere,
        url_overridden_by_dest: elsewhere,
        thumbnail: elsewhere,
        preview: {
          enabled: true,
          images: [
            {
              id: PICTURE,
              source: { url: elsewhere, width: 1050, height: 1324 },
              resolutions: [{ url: elsewhere, width: 640, height: 807 }],
              variants: {},
            },
          ],
        },
      }),
    })
    expectPostCard(await metadataFor())
    for (const shape of SHAPES) {
      expect((await card(ID, shape)).everything).not.toContain('evil.example')
    }
    expect(mock.calls.filter(({ url }) => url.hostname === 'evil.example')).toEqual([])
  })

  it.each<[string, () => Parameters<typeof reddit>[0]]>([
    ['an NSFW post', () => ({ link: picturePost({ over_18: true }) })],
    [
      'an NSFW community',
      () => ({ link: picturePost({ sr_detail: { over_18: true, over18: true } }) }),
    ],
    ['a private community', () => ({ link: picturePost({ subreddit_type: 'private' }) })],
    ['a quarantined community', () => ({ link: picturePost({ quarantine: true }) })],
    ['a removed post', () => ({ link: picturePost({ removed_by_category: 'moderator' }) })],
    [
      'a deleted post',
      () => ({ link: picturePost({ removed_by_category: 'deleted', author: '[deleted]' }) }),
    ],
    ['a 403', () => ({ read: () => json({ reason: 'private' }, 403) })],
    ['a 404', () => ({ read: () => json({ message: 'Not Found' }, 404) })],
    ['a 500', () => ({ read: () => json({ message: 'error' }, 500) })],
    ['malformed JSON', () => ({ read: () => json('{not json') })],
    ['a refused app token', () => ({ token: () => json({ message: 'Unauthorized' }, 401) })],
    [
      'a post that does not say its community type',
      () => ({ link: picturePost({ subreddit_type: undefined }) }),
    ],
    [
      'a post that does not say whether it is quarantined',
      () => ({ link: picturePost({ quarantine: undefined }) }),
    ],
    [
      'an employees-only community',
      () => ({ link: picturePost({ subreddit_type: 'employees_only' }) }),
    ],
  ])('is the general card for %s', async (_, answers) => {
    reddit(answers())
    expectGeneralCard(await metadataFor())
    drawn.length = 0
    const response = await cardRoute()
    expect(response.status).toBeGreaterThanOrEqual(300)
    expect(response.status).toBeLessThan(400)
    expect(new URL(response.headers.get('location')!, ORIGIN).pathname).toBe(SHARE_IMAGE.url)
    expect(drawn).toHaveLength(0)
  })

  it("is the post's for a link to one of its comments", async () => {
    const mock = reddit()
    expectPostCard(await metadataFor(ID, `${POST_PATH}/def456`))
    expect(mock.reads()).toEqual([ID])
  })

  it('reads Reddit once for repeated and simultaneous requests, and again after 30 minutes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const mock = reddit()
    const everything = () =>
      Promise.all([metadataFor(), cardRoute(), cardRoute(ID, 'wide'), metadataFor()])
    await everything()
    await everything()
    expect(mock.reads()).toEqual([ID])
    expect(mock.tokenRequests()).toHaveLength(1)
    expect(new URLSearchParams(mock.tokenRequests()[0]!.body).get('grant_type')).toBe(
      'client_credentials',
    )

    await vi.advanceTimersByTimeAsync(29 * 60_000)
    await everything()
    expect(mock.reads()).toEqual([ID])

    await vi.advanceTimersByTimeAsync(61_000)
    await everything()
    expect(mock.reads()).toEqual([ID, ID])
  })

  it('saves a failed read for a minute', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let failures = 1
    const mock = reddit({
      read: (id) => (failures-- > 0 ? json({ message: 'error' }, 500) : found(picturePost(), id)),
    })
    expectGeneralCard(await metadataFor())
    expectGeneralCard(await metadataFor())
    expect(mock.reads()).toEqual([ID])

    await vi.advanceTimersByTimeAsync(61_000)
    expectPostCard(await metadataFor())
    expect(mock.reads()).toEqual([ID, ID])
  })

  it('reads at most 60 new posts a minute', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const mock = reddit()
    const ids = Array.from({ length: 61 }, (_, index) => `post${index}`)
    const read = (id: string) => metadataFor(id, `/r/pics/comments/${id}/slug`)
    for (const id of ids.slice(0, 60)) expectPostCard(await read(id), id)
    expectGeneralCard(await read(ids[60]!))
    // A saved post costs no read, so the limit doesn't touch it.
    expectPostCard(await read(ids[0]!), ids[0])
    expect(mock.reads()).toEqual(ids.slice(0, 60))

    await vi.advanceTimersByTimeAsync(61_000)
    expectPostCard(await read(ids[60]!), ids[60])
    expect(mock.reads()).toEqual(ids)
  })

  it('is the general card when Reddit takes over 2 seconds', async () => {
    const mock = reddit({
      read: (id, signal) =>
        new Promise((resolve, reject) => {
          const timer = setTimeout(() => resolve(found(picturePost(), id)), 4000)
          signal.addEventListener('abort', () => {
            clearTimeout(timer)
            reject(signal.reason)
          })
        }),
    })
    // Loaded first, so only the wait for Reddit is timed.
    await sharedPage()
    const started = performance.now()
    expectGeneralCard(await metadataFor())
    const waited = performance.now() - started
    expect(waited).toBeGreaterThan(1900)
    expect(waited).toBeLessThan(3500)
    expect(mock.reads()).toEqual([ID])
  }, 10_000)

  it("asks Reddit as the app, never with a reader's cookie or token", async () => {
    const access = await sealAccess({
      accessToken: 'reader-access-token',
      expiresAt: Date.now() + 3_600_000,
    })
    const refresh = await sealRefresh({
      v: 1,
      refreshToken: 'reader-refresh-token',
      username: 'spez',
      scope: 'read',
    })
    const cookies = { [ACCESS_COOKIE]: access, [REFRESH_COOKIE]: refresh }
    const header = Object.entries(cookies)
      .map(([name, value]) => `${name}=${value}`)
      .join('; ')
    jar.current = fakeCookieJar(cookies)
    const mock = reddit()

    expectPostCard(await metadataFor())
    await cardRoute(ID, undefined, header)

    expect(mock.tokenRequests()[0]?.headers.get('authorization')).toMatch(/^Basic /)
    const read = mock.calls.find(({ url }) => url.hostname === 'oauth.reddit.test')
    expect(read?.headers.get('authorization')).toBe('Bearer app-token')
    for (const call of mock.calls) {
      expect(call.headers.get('cookie')).toBeNull()
      const sent = `${[...call.headers].join()} ${call.url.href} ${call.body}`
      for (const secret of ['reader-access-token', 'reader-refresh-token', access, refresh]) {
        expect(sent).not.toContain(secret)
      }
    }
  })

  it('keeps the post as where signing in leads', async () => {
    reddit()
    const { default: SharedPostPage } = await sharedPage()
    const html = await renderServer(
      createElement(SharedPostPage, pageProps(ID, POST_PATH) as PageProps),
    )
    const document = new new Window().DOMParser().parseFromString(html, 'text/html')
    const input = document.querySelector('form[action="/api/auth/login"] input[name="next"]')
    expect(input?.getAttribute('value')).toBe(POST_PATH)
  })

  it.each(['../me', 'abc/def', '..%2Fme', 'abc?x=1', 'ABC.json'])(
    'never asks Reddit for the crafted id %s',
    async (id) => {
      const mock = reddit()
      expectGeneralCard(await metadataFor(id, `/r/pics/comments/${id}`))
      const response = await cardRoute(id)
      expect(new URL(response.headers.get('location')!, ORIGIN).pathname).toBe(SHARE_IMAGE.url)
      expect(mock.calls.filter(({ url }) => url.pathname !== '/api/v1/access_token')).toEqual([])
    },
  )
})
