import { beforeEach, describe, expect, it, vi } from 'vitest'

const redditFetch = vi.fn<(path: string, request: unknown) => Promise<unknown>>()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
const posted = { scripted: true }
vi.mock('next/headers', () => ({
  headers: async () => new Headers(posted.scripted ? { 'next-action': 'abc' } : {}),
}))
const redirect = vi.fn()
vi.mock('next/navigation', () => ({ redirect, unstable_rethrow: vi.fn() }))
const refresh = vi.fn()
vi.mock('next/cache', () => ({ refresh }))
const getUsername = vi.fn(async (): Promise<string | null> => 'spez')
vi.mock('@/lib/auth/session', () => ({
  getUsername,
  requireAuth: vi.fn(async () => ({
    accessToken: 'tok',
    username: 'spez',
    scopes: ['submit', 'flair'],
  })),
  SessionUnavailableError: class extends Error {},
}))
const waitForPost = vi.fn()
vi.mock('@/lib/reddit/processing', () => ({ waitForPost }))

const { createPost, prepareUpload } = await import('@/app/actions/submit')
const { sealUpload } = await import('@/lib/reddit/uploads')

const seal = (kind: 'image' | 'video', assetId: string, username = 'spez') =>
  sealUpload({ username, kind, assetId, url: `https://bucket/${assetId}` })

let title = 0
function form(entries: [string, string][]) {
  const data = new FormData()
  data.set('sr', 'pics')
  data.set('title', `Files ${(title += 1)}`)
  for (const [key, value] of entries) data.append(key, value)
  return data
}

/** A media post's fields: each file's reference and caption. */
const media = async (...files: ['image' | 'video', string, string?][]) => {
  const entries: [string, string][] = [['kind', 'media']]
  for (const [kind, id, caption = ''] of files) {
    entries.push(['asset', await seal(kind, id)], ['caption', caption])
  }
  return entries
}

const socket = { json: { errors: [], data: { websocket_url: 'wss://x.redditmedia.com/1' } } }

beforeEach(() => {
  redditFetch.mockReset().mockResolvedValue(socket)
  waitForPost.mockReset().mockResolvedValue({ postId: 'new1' })
  redirect.mockClear()
  getUsername.mockResolvedValue('spez')
  posted.scripted = true
})

describe('a picture post', () => {
  it("names the upload's address, and opens the post the socket names", async () => {
    const data = form([...(await media(['image', 'a1'])), ['url', 'https://ignored.example']])
    await expect(createPost(null, data)).resolves.toEqual({
      ok: true,
      href: '/r/pics/comments/new1',
    })
    expect(redditFetch).toHaveBeenCalledExactlyOnceWith('/api/submit', {
      token: 'tok',
      method: 'POST',
      form: {
        api_type: 'json',
        sr: 'pics',
        title: data.get('title'),
        kind: 'image',
        url: 'https://bucket/a1',
        nsfw: false,
        spoiler: false,
        sendreplies: true,
      },
    })
    expect(waitForPost).toHaveBeenCalledWith('wss://x.redditmedia.com/1')
  })

  it.each([
    [null, socket],
    [null, { json: { errors: [], data: {} } }],
  ])("says it is processing when the post's address is not known", async (result, answer) => {
    redditFetch.mockResolvedValue(answer)
    waitForPost.mockResolvedValue(result)
    await expect(createPost(null, form(await media(['image', 'a1'])))).resolves.toEqual({
      ok: true,
      href: '/user/spez?tab=submitted',
      processing: true,
    })
  })

  it("does not call a post sent when Reddit doesn't confirm it", async () => {
    redditFetch.mockResolvedValue({ json: { errors: [] } })
    const state = await createPost(null, form(await media(['image', 'a1'])))
    expect(state).toMatchObject({ ok: false })
    expect(state && !state.ok && state.error.message).toMatch(/didn't confirm/)
    expect(waitForPost).not.toHaveBeenCalled()
  })

  it('refuses when Reddit could not process the file', async () => {
    waitForPost.mockResolvedValue('failed')
    await expect(createPost(null, form(await media(['image', 'a1'])))).resolves.toMatchObject({
      ok: false,
      field: 'media',
      error: { message: expect.stringContaining("couldn't process") },
    })
  })

  it("shows a refusal about the picture's address at the files", async () => {
    redditFetch.mockResolvedValue({ json: { errors: [['BAD_URL', 'bad url', 'url']] } })
    await expect(createPost(null, form(await media(['image', 'a1'])))).resolves.toMatchObject({
      ok: false,
      field: 'media',
    })
  })
})

describe('a video post', () => {
  it('sends the video with its poster', async () => {
    const data = form([...(await media(['video', 'v1'])), ['poster', await seal('image', 'p1')]])
    await createPost(null, data)
    expect(redditFetch.mock.calls[0]![1]).toMatchObject({
      form: { kind: 'video', url: 'https://bucket/v1', video_poster_url: 'https://bucket/p1' },
    })
  })

  it.each([
    [[], /poster picture/],
    [[['poster', 'forged']], /expired/],
  ] as [[string, string][], RegExp][])('needs its poster (%o)', async (extra, words) => {
    const state = await createPost(null, form([...(await media(['video', 'v1'])), ...extra]))
    expect(state).toMatchObject({ ok: false, field: 'media' })
    expect(state && !state.ok && state.error.message).toMatch(words)
    expect(redditFetch).not.toHaveBeenCalled()
  })
})

describe('a gallery', () => {
  it('sends the pictures in order with their captions, as JSON', async () => {
    redditFetch.mockResolvedValue({
      json: { errors: [], data: { url: 'https://www.reddit.com/r/pics/comments/gal1/t/' } },
    })
    const data = form([
      ...(await media(['image', 'a1', 'First'], ['image', 'a2'])),
      ['flairId', 'f-1'],
      ['flairText', 'Mine'],
      ['nsfw', 'on'],
    ])
    await expect(createPost(null, data)).resolves.toEqual({
      ok: true,
      href: '/r/pics/comments/gal1',
    })
    expect(redditFetch).toHaveBeenCalledExactlyOnceWith('/api/submit_gallery_post.json', {
      token: 'tok',
      method: 'POST',
      json: {
        api_type: 'json',
        show_error_list: true,
        sr: 'pics',
        title: data.get('title'),
        items: [
          { media_id: 'a1', caption: 'First', outbound_url: '' },
          { media_id: 'a2', caption: '', outbound_url: '' },
        ],
        nsfw: true,
        spoiler: false,
        sendreplies: true,
        validate_on_submit: true,
        flair_id: 'f-1',
        flair_text: 'Mine',
      },
    })
  })

  it("does not invent a post when Reddit doesn't name one", async () => {
    redditFetch.mockResolvedValue({ json: { errors: [] } })
    const state = await createPost(null, form(await media(['image', 'a1'], ['image', 'a2'])))
    expect(state && !state.ok && state.error.message).toMatch(/didn't confirm/)
  })
})

describe('what the form is refused for', () => {
  it.each([
    [[['kind', 'media']], 'media', /Add an image or a video/],
    [
      [
        ['kind', 'media'],
        ['asset', 'https://evil.example/a.png'],
      ],
      'media',
      /expired/,
    ],
    [[['kind', 'link']], 'url', /Add a link/],
    [[['flairId', 'bad id']], 'flair', /flair isn't valid/],
    [
      [
        ['flairId', 'f1'],
        ['flairText', 'x'.repeat(65)],
      ],
      'flair',
      /64 characters/,
    ],
    [[['kind', 'poll']], 'kind', /./],
  ] as [[string, string][], string, RegExp][])('%o', async (entries, field, words) => {
    const state = await createPost(null, form(entries))
    expect(state).toMatchObject({ ok: false, field })
    expect(state && !state.ok && state.error.message).toMatch(words)
    expect(redditFetch).not.toHaveBeenCalled()
  })

  it("someone else's upload", async () => {
    const data = form([
      ['kind', 'media'],
      ['asset', await seal('image', 'a1', 'someone')],
    ])
    await expect(createPost(null, data)).resolves.toMatchObject({ ok: false, field: 'media' })
    expect(redditFetch).not.toHaveBeenCalled()
  })

  it('a video among pictures, or a long caption', async () => {
    const mixed = form(await media(['video', 'v1'], ['image', 'a1']))
    const state = await createPost(null, mixed)
    expect(state && !state.ok && state.error.message).toMatch(/on its own/)
    const long = await createPost(null, form(await media(['image', 'a1', 'x'.repeat(181)])))
    expect(long && !long.ok && long.error.message).toMatch(/180 characters/)
  })

  it("Reddit's own flair refusal, at the flair", async () => {
    redditFetch.mockResolvedValue({
      json: { errors: [['SUBMIT_VALIDATION_FLAIR_REQUIRED', 'your post needs flair', null]] },
    })
    await expect(createPost(null, form([]))).resolves.toMatchObject({ ok: false, field: 'flair' })
  })
})

describe('the tabs', () => {
  const ok = { json: { errors: [], data: { id: 't1' } } }

  it('send only what their own tab holds', async () => {
    redditFetch.mockResolvedValue(ok)
    await createPost(
      null,
      form([
        ['kind', 'text'],
        ['url', 'https://example.com'],
        ['text', 'Words'],
        ['flairId', 'f1'],
      ]),
    )
    expect(redditFetch.mock.calls[0]![1]).toMatchObject({
      form: { kind: 'self', text: 'Words', flair_id: 'f1' },
    })
    await createPost(
      null,
      form([
        ['kind', 'link'],
        ['url', 'https://example.com'],
        ['text', 'Words'],
      ]),
    )
    expect(redditFetch.mock.calls[1]![1]).toMatchObject({ form: { kind: 'link' } })
  })
})

describe('prepareUpload', () => {
  it('passes with a session, and says when it has ended', async () => {
    await expect(prepareUpload()).resolves.toMatchObject({ ok: true })
    getUsername.mockResolvedValue(null)
    await expect(prepareUpload()).resolves.toMatchObject({
      ok: false,
      error: { code: 'SIGNED_OUT' },
    })
  })
})
