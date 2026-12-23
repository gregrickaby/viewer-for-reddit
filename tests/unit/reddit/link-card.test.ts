import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'

import { logger } from '@/lib/logger'
import { getLinkCard, MAX_CARDS } from '@/lib/reddit/link-card'
import { clearProcessMaps } from '@/lib/reddit/process-map'
import { sample, type Sample } from '@/tests/helpers/fixtures'

const PICTURE = 'https://preview.redd.it/pic.png'

const link = (changes: Sample = {}): Sample => ({
  ...sample('Link', (value) => value.is_self === true),
  over_18: false,
  spoiler: false,
  quarantine: false,
  subreddit_type: 'public',
  removed_by_category: null,
  hide_score: false,
  crosspost_parent_list: undefined,
  sr_detail: { over_18: false },
  crosspost_parent: undefined,
  ...changes,
})

const picture = {
  is_self: false,
  post_hint: 'image',
  url: 'https://i.redd.it/pic.png',
  url_overridden_by_dest: 'https://i.redd.it/pic.png',
  preview: {
    images: [
      {
        source: { url: PICTURE, width: 2000, height: 1000 },
        resolutions: [{ url: `${PICTURE}?w=1080`, width: 1080, height: 540 }],
      },
    ],
  },
}

const listing = (children: unknown[]) => ({ kind: 'Listing', data: { children } })

/** Reddit, answering every post read with `post`. */
function mockReddit(post: Sample | null = link()) {
  const fetchMock = vi.fn(async (input: URL) => {
    if (input.pathname === '/api/v1/access_token') {
      return new Response(
        '{"access_token":"app","token_type":"bearer","expires_in":86400,"scope":"*"}',
      )
    }
    const children = post ? [{ kind: 't3', data: post }] : []
    return new Response(JSON.stringify([listing(children), listing([])]))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const reads = (fetchMock: ReturnType<typeof mockReddit>) =>
  fetchMock.mock.calls.filter(([url]) => url.hostname === 'oauth.reddit.test').length

let warn: MockInstance

beforeEach(() => {
  warn = vi.spyOn(logger, 'warn').mockImplementation(async () => {})
  clearProcessMaps('app-token', 'app-token-request', 'link-cards', 'link-card-reads', 'budgets')
})

afterEach(() => {
  vi.useRealTimers()
})

describe('a link card', () => {
  it('holds only what a preview shows', async () => {
    mockReddit(link({ ...picture, title: 'A title', score: 5, num_comments: 2 }))
    expect(await getLinkCard('abc')).toEqual({
      title: 'A title',
      community: expect.any(String),
      score: 5,
      numComments: 2,
      isVideo: false,
      picture: { src: `${PICTURE}?w=1080`, width: 1080, height: 540 },
      communityIcon: null,
    })
  })

  const tall = (widths: number[]) => ({
    ...picture,
    preview: {
      images: [
        {
          source: { url: PICTURE, width: 1080, height: 30_000 },
          resolutions: widths.map((width) => ({
            url: `${PICTURE}?w=${width}`,
            width,
            height: Math.round((width * 30_000) / 1080),
          })),
        },
      ],
    },
  })

  it('takes the widest rendition of a tall picture that stays under 8 megapixels', async () => {
    mockReddit(link(tall([216, 320, 640])))
    expect(await getLinkCard('abc')).toMatchObject({
      picture: { src: `${PICTURE}?w=320`, width: 320, height: 8889 },
    })
  })

  it('has no picture when every rendition is over 8 megapixels', async () => {
    mockReddit(link(tall([])))
    expect(await getLinkCard('abc')).toMatchObject({ picture: null })
  })

  it.each<[string, Sample, boolean]>([
    [
      'YouTube',
      {
        post_hint: 'rich:video',
        url: 'https://youtu.be/dQw4w9WgXcQ',
        url_overridden_by_dest: 'https://youtu.be/dQw4w9WgXcQ',
        domain: 'youtu.be',
      },
      true,
    ],
    [
      'Giphy',
      {
        post_hint: 'link',
        url: 'https://giphy.com/gifs/abc123',
        url_overridden_by_dest: 'https://giphy.com/gifs/abc123',
        domain: 'giphy.com',
      },
      false,
    ],
  ])(
    'has no picture when a %s post has only a still the card cannot download',
    async (_, post, isVideo) => {
      mockReddit(link({ is_self: false, preview: undefined, ...post }))
      expect(await getLinkCard('abc')).toMatchObject({ picture: null, isVideo })
    },
  )

  it('logs a failed read by the name of its error only', async () => {
    vi.stubGlobal('fetch', async (input: URL) =>
      input.pathname === '/api/v1/access_token'
        ? new Response(
            '{"access_token":"app","token_type":"bearer","expires_in":86400,"scope":"*"}',
          )
        : new Response('[{"nope":1}]'),
    )
    expect(await getLinkCard('abc')).toBe('general')
    expect(warn).toHaveBeenCalledExactlyOnceWith('[reddit:link-card] read failed', {
      error: 'RedditSchemaError',
    })
  })

  it.each([403, 404])('does not log a %s, which is an answer', async (status) => {
    vi.stubGlobal('fetch', async (input: URL) =>
      input.pathname === '/api/v1/access_token'
        ? new Response(
            '{"access_token":"app","token_type":"bearer","expires_in":86400,"scope":"*"}',
          )
        : new Response('{}', { status }),
    )
    expect(await getLinkCard('abc')).toBe('general')
    expect(warn).not.toHaveBeenCalled()
  })

  it('leaves out votes the community hides', async () => {
    mockReddit(link({ hide_score: true }))
    expect(await getLinkCard('abc')).toMatchObject({ score: null })
  })

  it('shows the first picture of a gallery', async () => {
    mockReddit(
      link({
        is_self: false,
        is_gallery: true,
        gallery_data: { items: [{ media_id: 'one' }, { media_id: 'two' }] },
        media_metadata: Object.fromEntries(
          ['one', 'two'].map((id) => [
            id,
            { status: 'valid', e: 'Image', s: { u: `${PICTURE}?${id}`, x: 400, y: 300 } },
          ]),
        ),
      }),
    )
    expect(await getLinkCard('abc')).toMatchObject({
      picture: { src: `${PICTURE}?one`, width: 400, height: 300 },
    })
  })

  it.each<[string, Sample]>([
    ['NSFW', { over_18: true }],
    ['in an NSFW community', { sr_detail: { over_18: true } }],
    ['in an NSFW community, spelled `over18`', { sr_detail: { over18: true } }],
    ['quarantined', { quarantine: true }],
    ['removed', { removed_by_category: 'moderator' }],
    ['in a private community', { subreddit_type: 'private' }],
    ['in a community of an unknown type', { subreddit_type: 'something_new' }],
    ['missing its community type', { subreddit_type: undefined }],
    ['missing its quarantine value', { quarantine: undefined }],
    ['a crosspost of an NSFW post', { crosspost_parent_list: [link({ over_18: true })] }],
  ])('is the general card for a post that is %s', async (_, changes) => {
    mockReddit(link(changes))
    expect(await getLinkCard('abc')).toBe('general')
  })

  const crosspost = (original: Sample) =>
    link({ crosspost_parent: 't3_orig', crosspost_parent_list: [original] })

  it.each<[string, Sample]>([
    ['private', { subreddit_type: 'private' }],
    ['missing its community type', { subreddit_type: undefined }],
    ['missing its quarantine value', { quarantine: undefined }],
    ['silent about removal', { removed_by_category: undefined }],
  ])('is the general card for a crosspost of a post that is %s', async (_, changes) => {
    mockReddit(crosspost(link(changes)))
    expect(await getLinkCard('abc')).toBe('general')
  })

  it.each<[string, Sample]>([
    ['left out', { crosspost_parent_list: undefined }],
    ['malformed', { crosspost_parent_list: [{ id: 1 }] }],
  ])('is the general card for a crosspost whose original is %s', async (_, changes) => {
    mockReddit(link({ crosspost_parent: 't3_orig', ...changes }))
    expect(await getLinkCard('abc')).toBe('general')
  })

  it.each<[string, Sample]>([
    ['without community details', { sr_detail: undefined }],
    ['with malformed community details', { sr_detail: 'nope' }],
    ['with no NSFW value for its community', { sr_detail: {} }],
    ['silent about removal', { removed_by_category: undefined }],
  ])('is the general card for a post %s', async (_, changes) => {
    mockReddit(link(changes))
    expect(await getLinkCard('abc')).toBe('general')
  })

  it('takes a community marked not NSFW as `over18`', async () => {
    mockReddit(link({ sr_detail: { over18: false } }))
    expect(await getLinkCard('abc')).not.toBe('general')
  })

  it('needs no community details on a crosspost original', async () => {
    mockReddit(crosspost(link({ sr_detail: undefined })))
    expect(await getLinkCard('abc')).not.toBe('general')
  })

  it('hides the picture of a crossposted spoiler', async () => {
    mockReddit(crosspost(link({ ...picture, spoiler: true })))
    expect(await getLinkCard('abc')).toMatchObject({ picture: null })
  })

  it('is the general card when Reddit has no such post', async () => {
    mockReddit(null)
    expect(await getLinkCard('abc')).toBe('general')
  })

  it('never asks Reddit for something that is not an id', async () => {
    const fetchMock = mockReddit()
    expect(await getLinkCard('../me')).toBe('general')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('is shared by everyone who asks at once', async () => {
    const fetchMock = mockReddit()
    await Promise.all([getLinkCard('abc'), getLinkCard('abc')])
    expect(reads(fetchMock)).toBe(1)
  })

  it('keeps a limited number, dropping the oldest', async () => {
    vi.useFakeTimers()
    const fetchMock = mockReddit()
    // At one read a second, the limit of 60 a minute is never passed.
    for (let index = 0; index <= MAX_CARDS; index++) {
      await getLinkCard(`p${index}`)
      vi.setSystemTime(Date.now() + 1001)
    }
    await getLinkCard(`p${MAX_CARDS}`)
    expect(reads(fetchMock)).toBe(MAX_CARDS + 1)
    await getLinkCard('p0')
    expect(reads(fetchMock)).toBe(MAX_CARDS + 2)
  })

  it('stops waiting for a token after 2 seconds', async () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}))
    const started = performance.now()
    expect(await getLinkCard('abc')).toBe('general')
    expect(performance.now() - started).toBeGreaterThan(1900)
  }, 10_000)
})
