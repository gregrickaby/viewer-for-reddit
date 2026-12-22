import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Uploads from '@/lib/reddit/uploads'

const sent = { headers: {} as Record<string, string> }
vi.mock('next/headers', () => ({ headers: async () => new Headers(sent.headers) }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(), unstable_rethrow: vi.fn() }))
const requireAuth = vi.fn<() => Promise<{ username: string; accessToken: string }>>()
vi.mock('@/lib/auth/session', () => ({
  requireAuth,
  SessionUnavailableError: class extends Error {},
}))
const leaseAsset = vi.fn()
const sendToBucket = vi.fn()
vi.mock('@/lib/reddit/uploads', async (original) => ({
  ...(await original<typeof Uploads>()),
  leaseAsset,
  sendToBucket,
}))

const { POST } = await import('@/app/api/upload/route')
const { unsealUpload, UploadError } = await import('@/lib/reddit/uploads')
const { RedditAuthError } = await import('@/lib/reddit/errors')
const { VIDEO_MAX_BYTES, IMAGE_MAX_BYTES } = await import('@/lib/post-form')

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5])

function request(body: Uint8Array | null = PNG, headers: Record<string, string> = {}): Request {
  return new Request('http://localhost:3000/api/upload', {
    method: 'POST',
    headers: {
      'content-type': 'image/png',
      ...(body ? { 'content-length': String(body.length) } : {}),
      ...headers,
    },
    body: body as BodyInit | null,
  })
}

/** Reads what the route would send on, as the real upload does. */
let received = 0
async function drain(_lease: unknown, _type: unknown, chunks: AsyncIterable<Uint8Array>) {
  received = 0
  for await (const chunk of chunks) received += chunk.length
}

beforeEach(() => {
  sent.headers = { origin: 'http://localhost:3000', host: 'localhost:3000' }
  requireAuth.mockReset().mockResolvedValue({ username: 'me', accessToken: 'tok' })
  leaseAsset.mockReset().mockResolvedValue({ assetId: 'a1', fileUrl: 'https://bucket/k' })
  sendToBucket.mockReset().mockImplementation(drain)
})

const message = async (response: Response) =>
  ((await response.json()) as { error: { message: string } }).error.message

describe('POST /api/upload', () => {
  it("streams the file on and answers with a reference only this reader's post can use", async () => {
    const response = await POST(request())
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('private, no-store')
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    const { data } = (await response.json()) as { data: { asset: string } }
    expect(data.asset).not.toContain('bucket')
    await expect(unsealUpload(data.asset, 'me')).resolves.toMatchObject({
      kind: 'image',
      assetId: 'a1',
      url: 'https://bucket/k',
    })
    expect(received).toBe(PNG.length)
  })

  it.each<[Record<string, string>]>([
    [{ origin: 'https://evil.example' }],
    [{ origin: '' }],
    [{ origin: 'null' }],
    [{ 'sec-fetch-site': 'cross-site' }],
    [{ 'sec-fetch-site': 'same-site' }],
  ])('refuses a request from elsewhere (%o)', async (headers) => {
    Object.assign(sent.headers, headers)
    expect((await POST(request())).status).toBe(403)
    expect(requireAuth).not.toHaveBeenCalled()
  })

  it("takes the proxy's forwarded host, as Server Actions do", async () => {
    sent.headers = { origin: 'https://site.example', 'x-forwarded-host': 'site.example' }
    expect((await POST(request())).status).toBe(200)
  })

  it('needs a session', async () => {
    requireAuth.mockRejectedValue(new RedditAuthError())
    expect((await POST(request())).status).toBe(401)
    expect(leaseAsset).not.toHaveBeenCalled()
  })

  it.each([
    [request(PNG, { 'content-type': 'image/svg+xml' }), 415],
    [request(PNG, { 'content-type': 'image/jpeg' }), 415],
    [request(new Uint8Array([1, 2])), 415],
    [request(null), 411],
    [request(PNG, { 'content-length': String(IMAGE_MAX_BYTES + 1) }), 413],
    [
      request(PNG, {
        'content-type': 'video/mp4',
        'content-length': String(VIDEO_MAX_BYTES + 1),
      }),
      413,
    ],
  ])('refuses a bad file before asking Reddit (%#)', async (bad, status) => {
    expect((await POST(bad)).status).toBe(status)
    expect(leaseAsset).not.toHaveBeenCalled()
  })

  it.each([
    [PNG.length - 1, 413],
    [PNG.length + 5, 400],
  ])('stops a body that is not the %i bytes it declared', async (declared, status) => {
    const response = await POST(request(PNG, { 'content-length': String(declared) }))
    expect(response.status).toBe(status)
  })

  it('takes three uploads at once from one reader, and no more', async () => {
    let release: () => void = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    sendToBucket.mockImplementation(() => held)
    const running = [POST(request()), POST(request()), POST(request())]
    await vi.waitFor(() => expect(sendToBucket).toHaveBeenCalledTimes(3))
    expect((await POST(request())).status).toBe(429)
    requireAuth.mockResolvedValueOnce({ username: 'other', accessToken: 'tok' })
    const other = POST(request())
    release()
    expect((await other).status).toBe(200)
    await Promise.all(running)
    expect((await POST(request())).status).toBe(200)
  })

  it("passes on the upload's own words", async () => {
    sendToBucket.mockRejectedValue(new UploadError('That file is too large for Reddit.', 413))
    const response = await POST(request())
    expect(response.status).toBe(413)
    await expect(message(response)).resolves.toBe('That file is too large for Reddit.')
  })

  it('shows nothing raw from an unexpected failure', async () => {
    leaseAsset.mockRejectedValue(new Error('secret lease detail'))
    const response = await POST(request())
    expect(response.status).toBe(502)
    await expect(message(response)).resolves.toBe('Something went wrong. Try again.')
  })
})
