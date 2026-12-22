import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { redditFetch } from '@/lib/reddit/client'
import {
  RedditApiError,
  RedditAuthError,
  RedditForbiddenError,
  RedditNotFoundError,
  RedditRateLimitError,
  RedditSchemaError,
  RedditTimeoutError,
} from '@/lib/reddit/errors'
import {
  MAX_BUDGETS,
  MIN_REMAINING,
  recordRateLimit,
  resetRateLimit,
  secondsUntilAllowed,
} from '@/lib/reddit/rate-limit'

function respond(body: string, init: ResponseInit = { status: 200 }) {
  const fn = vi.fn(async () => new Response(body, init))
  vi.stubGlobal('fetch', fn)
  return fn
}

beforeEach(() => resetRateLimit())
afterEach(() => vi.unstubAllGlobals())

describe('redditFetch', () => {
  it('sends auth, user agent, and raw_json=1, and drops empty query values', async () => {
    const fetchMock = respond('{"ok":true}')
    await expect(
      redditFetch('/r/pics/hot', { token: 'tok', query: { limit: 25, after: undefined, t: null } }),
    ).resolves.toEqual({ ok: true })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit]
    expect(url.href).toBe('https://oauth.reddit.test/r/pics/hot?limit=25&raw_json=1')
    const headers = new Headers(init.headers)
    expect(headers.get('authorization')).toBe('Bearer tok')
    expect(headers.get('user-agent')).toBe('web-app:viewer-for-reddit:test (by u/test)')
    expect(init.method).toBe('GET')
  })

  it.each([
    ['an absolute URL', 'https://evil.test/x'],
    ['a protocol-relative URL', '//evil.test/x'],
    ['a protocol-relative URL on the API host', '//oauth.reddit.test/x'],
    ['a backslash', '/\\\\evil.test'],
    ['a tab hiding a second slash', '/\t/evil.test'],
    ['userinfo', '@evil.test'],
    ['a URL that does not parse', '//['],
    ['no leading slash', 'r/pics/hot'],
    ['dot segments', '/r/../api/v1/me'],
    ['encoded dot segments', '/r/%2e%2e/api/v1/me'],
  ])('refuses %s without sending the token', async (_case, path) => {
    const fetchMock = respond('{}')
    const error = await redditFetch(path, { token: 'secret-token' }).catch((e: unknown) => e)
    expect(error).toEqual(new Error('Refused a Reddit API path'))
    expect(Object.keys(error as Error)).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('takes the plus of a joined community address as written', async () => {
    const fetchMock = respond('{}')
    await redditFetch('/r/pics+aww/hot', { token: 't' })
    const [url] = fetchMock.mock.calls[0] as unknown as [URL]
    expect(url.pathname).toBe('/r/pics+aww/hot')
  })

  it('posts forms url-encoded', async () => {
    const fetchMock = respond('{}')
    await redditFetch('/api/vote', { token: 't', method: 'POST', form: { id: 't3_abc', dir: 1 } })
    const [, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit]
    expect(new Headers(init.headers).get('content-type')).toBe('application/x-www-form-urlencoded')
    expect(String(init.body)).toBe('id=t3_abc&dir=1')
  })

  it('treats an empty body as {}', async () => {
    respond('')
    await expect(redditFetch('/api/save', { token: 't', method: 'POST' })).resolves.toEqual({})
  })

  it.each([
    [401, RedditAuthError],
    [404, RedditNotFoundError],
    [500, RedditApiError],
  ])('maps HTTP %i to its error type', async (status, ErrorType) => {
    respond('{}', { status })
    await expect(redditFetch('/x', { token: 't' })).rejects.toBeInstanceOf(ErrorType)
  })

  it.each([
    ['an error status', '{}', { status: 500 }],
    ['a page that is not JSON', '<html>', { status: 200 }],
    ['a redirect', '', { status: 302 }],
  ])('leaves the username and feed name out of the message for %s', async (_case, body, init) => {
    respond(body, init)
    await expect(
      redditFetch('/api/multi/user/some-reader_1/m/plants', { token: 't', method: 'POST' }),
    ).rejects.toThrow(/\/user\/:name\/m\/:name$/)
  })

  it.each([
    ['private', 'private'],
    ['quarantined', 'quarantined'],
    ['banned', 'banned'],
    ['something-new', 'unknown'],
  ])('maps a 403 with reason %s', async (reason, expected) => {
    respond(JSON.stringify({ reason, message: 'Forbidden' }), { status: 403 })
    await expect(redditFetch('/r/x/about', { token: 't' })).rejects.toMatchObject({
      reason: expected,
    })
  })

  const bannedBody = JSON.stringify({ reason: 'banned', message: 'Not Found', error: 404 })

  it.each(['/r/x/about', '/r/x/hot'])('reports a banned community from %s', async (path) => {
    respond(bannedBody, { status: 404 })
    await expect(redditFetch(path, { token: 't' })).rejects.toMatchObject({
      name: 'RedditForbiddenError',
      reason: 'banned',
    })
  })

  it.each([
    ['another reason', '/r/x/about', '{"reason":"private","error":404}'],
    ['no reason', '/r/x/about', '{"message":"Not Found","error":404}'],
    ['an HTML page', '/r/x/about', '<!doctype html>'],
    ['an empty body', '/r/x/about', ''],
    ['a huge body', '/r/x/about', `{"reason":"banned","pad":"${'x'.repeat(10_000)}"}`],
    ['a user address', '/user/x/about', bannedBody],
    ['joined communities', '/r/x+y/hot', bannedBody],
  ])('keeps a 404 with %s as not found', async (_case, path, body) => {
    respond(body, { status: 404 })
    await expect(redditFetch(path, { token: 't' })).rejects.toBeInstanceOf(RedditNotFoundError)
  })

  it('treats a redirect or HTML response to a GET as not found', async () => {
    respond('', { status: 302, headers: { location: '/subreddits/search' } })
    await expect(redditFetch('/r/gone/about', { token: 't' })).rejects.toBeInstanceOf(
      RedditNotFoundError,
    )
    respond('<html>banned</html>')
    await expect(redditFetch('/r/gone/about', { token: 't' })).rejects.toBeInstanceOf(
      RedditNotFoundError,
    )
  })

  it('reports redirects and non-JSON bodies on writes as API errors', async () => {
    respond('', { status: 302, headers: { location: '/login' } })
    await expect(redditFetch('/api/vote', { token: 't', method: 'POST' })).rejects.toBeInstanceOf(
      RedditApiError,
    )
    respond('<html>oops</html>')
    await expect(redditFetch('/api/vote', { token: 't', method: 'POST' })).rejects.toThrow(
      /Non-JSON response/,
    )
  })

  it('maps a 403 with an unreadable body to an unknown reason', async () => {
    respond('not json', { status: 403 })
    await expect(redditFetch('/r/x/about', { token: 't' })).rejects.toMatchObject({
      reason: 'unknown',
    })
  })

  it('defaults the 429 retry window when Reddit omits it', async () => {
    respond('{}', { status: 429 })
    await expect(redditFetch('/x', { token: 't' })).rejects.toMatchObject({ resetSeconds: 60 })
  })

  it('surfaces 429 with the reset time', async () => {
    respond('{}', { status: 429, headers: { 'x-ratelimit-reset': '12.4' } })
    await expect(redditFetch('/x', { token: 't' })).rejects.toMatchObject({ resetSeconds: 13 })
  })

  it('fails fast once the reported budget is nearly spent', async () => {
    const fetchMock = respond('{}', {
      status: 200,
      headers: { 'x-ratelimit-remaining': String(MIN_REMAINING - 1), 'x-ratelimit-reset': '30' },
    })
    await redditFetch('/x', { token: 't' })
    await expect(redditFetch('/x', { token: 't' })).rejects.toBeInstanceOf(RedditRateLimitError)
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it("leaves one reader's spent budget out of another's way", async () => {
    const fetchMock = respond('{}', {
      headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '30' },
    })
    await redditFetch('/x', { token: 'first' })
    await redditFetch('/x', { token: 'second' })
    await expect(redditFetch('/x', { token: 'first' })).rejects.toBeInstanceOf(RedditRateLimitError)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('makes only the reader who got a 429 wait, even with no budget headers', async () => {
    const fetchMock = respond('{}', { status: 429 })
    await redditFetch('/x', { token: 'first' }).catch(() => {})
    await redditFetch('/x', { token: 'first' }).catch(() => {})
    expect(fetchMock).toHaveBeenCalledOnce()
    await redditFetch('/x', { token: 'second' }).catch(() => {})
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('remembers a bounded number of readers, and drops those whose window ended', () => {
    const spent = new Headers({ 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '30' })
    for (let i = 0; i <= MAX_BUDGETS; i += 1) recordRateLimit(`t${i}`, spent, 0)
    expect(secondsUntilAllowed('t0', 0)).toBe(0)
    expect(secondsUntilAllowed('t1', 0)).toBe(30)
    recordRateLimit('later', spent, 31_000)
    // Dropped, not only past: asked about its own window, it is still unknown.
    expect(secondsUntilAllowed('t1', 0)).toBe(0)
  })

  it('keeps sending while the budget is healthy', async () => {
    const fetchMock = respond('{}', {
      status: 200,
      headers: { 'x-ratelimit-remaining': '80', 'x-ratelimit-reset': '30' },
    })
    await redditFetch('/x', { token: 't' })
    await redditFetch('/x', { token: 't' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

describe('error classes', () => {
  it('carry their own names and details', () => {
    expect(new RedditForbiddenError('private').name).toBe('RedditForbiddenError')
    expect(new RedditRateLimitError(3).message).toContain('3s')
    const api = new RedditApiError('Thread locked', 200, 'THREAD_LOCKED', 'parent')
    expect(api).toMatchObject({ status: 200, code: 'THREAD_LOCKED', field: 'parent' })
    const schema = new RedditSchemaError('/best', [{ path: ['data'] }])
    expect(schema).toMatchObject({ name: 'RedditSchemaError', status: 502, endpoint: '/best' })
    expect(schema.message).toContain('/best')
  })
})

describe('redditFetch timeouts', () => {
  afterEach(() => vi.restoreAllMocks())

  /** A fetch that never answers and rejects when its signal aborts. */
  function stall() {
    const fn = vi.fn(
      (_url: URL, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(init.signal?.reason))
        }),
    )
    vi.stubGlobal('fetch', fn)
    return fn
  }

  it('gives up with a RedditTimeoutError when Reddit does not answer', async () => {
    const timeout = new AbortController()
    const spy = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeout.signal)
    stall()
    const pending = redditFetch('/r/pics/hot', { token: 't' })
    timeout.abort(new DOMException('timed out', 'TimeoutError'))
    const error = await pending.catch((e: unknown) => e)
    expect(error).toBeInstanceOf(RedditTimeoutError)
    expect(error).toMatchObject({ status: 504 })
    expect(spy).toHaveBeenCalledWith(10_000)
  })

  it('times out while reading the body', async () => {
    const timeout = new AbortController()
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeout.signal)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: URL, init: RequestInit) => {
        const body = new ReadableStream({
          start(controller) {
            init.signal?.addEventListener('abort', () => controller.error(init.signal?.reason))
          },
        })
        return new Response(body, { status: 200 })
      }),
    )
    const pending = redditFetch('/r/pics/hot', { token: 't' })
    await Promise.resolve()
    timeout.abort(new DOMException('timed out', 'TimeoutError'))
    await expect(pending).rejects.toBeInstanceOf(RedditTimeoutError)
  })

  it("leaves the caller's own abort alone", async () => {
    const caller = new AbortController()
    stall()
    const pending = redditFetch('/r/pics/hot', { token: 't', signal: caller.signal })
    caller.abort(new Error('navigated away'))
    const error = await pending.catch((e: unknown) => e)
    expect(error).not.toBeInstanceOf(RedditTimeoutError)
    expect(error).toMatchObject({ message: 'navigated away' })
  })
})

describe('redditFetch streams', () => {
  it('reports a timeout, not a missing page, when it fires while a 404 body is read', async () => {
    const timeout = new AbortController()
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeout.signal)
    const body = new ReadableStream({
      pull(controller) {
        timeout.abort(new DOMException('timed out', 'TimeoutError'))
        controller.error(timeout.signal.reason)
      },
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(body, { status: 404 })),
    )
    await expect(redditFetch('/r/x/about', { token: 't' })).rejects.toBeInstanceOf(
      RedditTimeoutError,
    )
  })

  it.each([
    [401, '/api/v1/me'],
    [404, '/api/v1/me'],
    [429, '/api/v1/me'],
    [302, '/api/v1/me'],
  ])('releases the body of a %i', async (status, path) => {
    const cancel = vi.fn()
    const body = new ReadableStream({ cancel })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(body, { status })),
    )
    await expect(redditFetch(path, { token: 't' })).rejects.toThrow()
    expect(cancel).toHaveBeenCalled()
  })
})
