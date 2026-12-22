import { createServer, type IncomingHttpHeaders, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { sealData } from 'iron-session'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const redditFetch = vi.fn<(path: string, request: unknown) => Promise<unknown>>()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
const warn = vi.fn()
vi.mock('@/lib/logger', () => ({ logger: { debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() } }))
vi.mock('@/lib/auth/session', () => ({
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: 'me' })),
}))

const { leaseAsset, looksLike, sealUpload, sendToBucket, unsealUpload, UploadError } =
  await import('@/lib/reddit/uploads')
const { env } = await import('@/lib/env')

const lease = (action = '//reddit-uploaded-media.s3-accelerate.amazonaws.com') => ({
  args: {
    action,
    fields: [
      { name: 'acl', value: 'private' },
      { name: 'key', value: 'rte_images/abc' },
    ],
  },
  asset: { asset_id: 'asset1', websocket_url: 'wss://example' },
})

beforeEach(() => {
  redditFetch.mockReset().mockResolvedValue(lease())
  warn.mockReset()
})

describe('leaseAsset', () => {
  it('asks with the type and a name of its own, and reads where the file goes', async () => {
    await expect(leaseAsset('image/jpeg')).resolves.toMatchObject({
      assetId: 'asset1',
      fileUrl: 'https://reddit-uploaded-media.s3-accelerate.amazonaws.com/rte_images/abc',
    })
    expect(redditFetch).toHaveBeenCalledWith('/api/media/asset.json', {
      token: 'tok',
      method: 'POST',
      form: { filepath: 'upload.jpg', mimetype: 'image/jpeg' },
    })
  })

  it.each([
    '//evil.example.com',
    '//reddit-uploaded-media.s3-accelerate.amazonaws.com.evil.com',
    'http://reddit-uploaded-media.s3-accelerate.amazonaws.com',
    '//user@reddit-uploaded-media.s3-accelerate.amazonaws.com',
    '//reddit-uploaded-media.s3-accelerate.amazonaws.com:8443',
    '//169.254.169.254/latest',
    '//localhost:4010',
  ])('refuses to upload to %s', async (action) => {
    redditFetch.mockResolvedValue(lease(action))
    await expect(leaseAsset('image/png')).rejects.toThrow("an upload address this site doesn't use")
  })

  it('fails with a clear message on a shape it does not know', async () => {
    redditFetch.mockResolvedValue({ args: {} })
    await expect(leaseAsset('image/png')).rejects.toThrow('Unexpected response shape')
    redditFetch.mockResolvedValue({ ...lease(), args: { ...lease().args, fields: [] } })
    await expect(leaseAsset('image/png')).rejects.toThrow("didn't say where")
  })

  it('refuses a field that could break out of the multipart form', async () => {
    const bad = lease()
    bad.args.fields[0]!.value = 'a\r\nb'
    redditFetch.mockResolvedValue(bad)
    await expect(leaseAsset('image/png')).rejects.toThrow('Unexpected response shape')
  })
})

describe('looksLike', () => {
  const bytes = (...parts: (string | number[])[]) => {
    const all = parts.flatMap((part) =>
      typeof part === 'string' ? [...part].map((c) => c.charCodeAt(0)) : part,
    )
    return new Uint8Array([...all, ...Array<number>(12).fill(0)])
  }
  const png = bytes([0x89], 'PNG\r\n', [0x1a, 0x0a])

  it.each([
    ['image/png', png],
    ['image/jpeg', bytes([0xff, 0xd8, 0xff])],
    ['image/gif', bytes('GIF89a')],
    ['image/webp', bytes('RIFF', [0, 0, 0, 0], 'WEBP')],
    ['video/mp4', bytes([0, 0, 0, 24], 'ftypisom')],
    ['video/quicktime', bytes([0, 0, 0, 20], 'ftypqt  ')],
    ['video/quicktime', bytes([0, 0, 0, 8], 'moov')],
  ])('takes a real %s', (type, data) => {
    expect(looksLike(data, type)).toBe(true)
  })

  it.each([
    ['image/jpeg', png],
    ['video/mp4', bytes([0, 0, 0, 24], 'ftypheic')],
    ['image/png', bytes('<svg>')],
    ['text/html', png],
    ['image/png', new Uint8Array([0x89, 0x50])],
  ])('refuses a %s whose bytes say otherwise', (type, data) => {
    expect(looksLike(data, type)).toBe(false)
  })
})

describe('sendToBucket', () => {
  let server: Server
  let port = 0
  let got: { headers: IncomingHttpHeaders; body: string }
  let reply = { status: 201, body: '' }

  beforeAll(async () => {
    server = createServer((request, response) => {
      const chunks: Buffer[] = []
      request.on('data', (chunk: Buffer) => chunks.push(chunk))
      request.on('end', () => {
        got = { headers: request.headers, body: Buffer.concat(chunks).toString('latin1') }
        response.writeHead(reply.status)
        response.end(reply.body)
      })
    })
    await new Promise<void>((resolve) => server.listen(0, resolve))
    port = (server.address() as AddressInfo).port
  })
  afterAll(() => void server.close())

  async function* chunks() {
    yield new TextEncoder().encode('hello ')
    yield new TextEncoder().encode('world')
  }
  const send = () =>
    sendToBucket(
      {
        url: new URL(`http://localhost:${port}/`),
        fields: lease().args.fields,
        assetId: 'asset1',
        fileUrl: 'x',
      },
      'image/png',
      chunks(),
      11,
      new AbortController().signal,
    )

  it("streams the fields in order, then the file, with the whole body's length", async () => {
    reply = { status: 201, body: '' }
    await send()
    expect(got.headers['content-length']).toBe(String(got.body.length))
    expect(got.headers['transfer-encoding']).toBeUndefined()
    const names = [...got.body.matchAll(/; name="(\w+)"/g)].map((match) => match[1])
    expect(names).toEqual(['acl', 'key', 'file'])
    expect(got.body).toContain('filename="upload.png"')
    expect(got.body).toContain('\r\n\r\nhello world\r\n--upload-')
  })

  it("says how large a file may be when Reddit's storage refuses its size", async () => {
    reply = {
      status: 400,
      body: '<Error><Code>EntityTooLarge</Code><Message>x</Message><ProposedSize>25000000</ProposedSize><MaxSizeAllowed>20971520</MaxSizeAllowed></Error>',
    }
    await expect(send()).rejects.toThrow('(25 MB; the limit is 21 MB)')
  })

  const to = (url: string, body: AsyncIterable<Uint8Array>, signal?: AbortSignal) =>
    sendToBucket(
      { url: new URL(url), fields: [], assetId: 'a', fileUrl: 'x' },
      'video/mp4',
      body,
      11,
      signal ?? new AbortController().signal,
    )

  it("keeps the file's own refusal when reading it fails", async () => {
    async function* broken() {
      yield new TextEncoder().encode('hello')
      throw new UploadError("The file didn't arrive whole. Try again.", 400)
    }
    await expect(to(`http://localhost:${port}/`, broken())).rejects.toThrow("didn't arrive whole")
  })

  it('has one plain message when the storage cannot be reached or the reader cancels', async () => {
    await expect(to('http://localhost:1/', chunks())).rejects.toThrow("didn't go through")
    const gone = AbortSignal.abort()
    await expect(to(`http://localhost:${port}/`, chunks(), gone)).rejects.toThrow(
      "didn't go through",
    )
  })

  it.each([301, 307])('does not take a %i for a stored file', async (status) => {
    reply = { status, body: '' }
    await expect(send()).rejects.toThrow("didn't go through")
  })

  it('has one plain message for any other refusal', async () => {
    reply = { status: 403, body: '<Error><Code>AccessDenied</Code></Error>' }
    await expect(send()).rejects.toEqual(expect.any(UploadError))
  })

  it("logs a refused upload once, with the status and the storage's code", async () => {
    reply = { status: 403, body: '<Error><Code>AccessDenied</Code></Error>' }
    await expect(send()).rejects.toThrow()
    expect(warn.mock.calls).toEqual([
      ['[reddit:upload] failed', { status: 403, code: 'AccessDenied' }],
    ])
  })

  it('puts no name, address, key, field, username or response body in the log', async () => {
    const secrets = ['holiday.png', 'rte_images/abc', 'private', 'tok-123', 'spez', 's3.amazonaws']
    reply = {
      status: 400,
      body: `<Error><Code>${secrets.join(' ')}</Code><Message>${secrets.join(' ')}</Message><Key>rte_images/abc</Key></Error>`,
    }
    await expect(send()).rejects.toThrow()
    expect(warn.mock.calls).toEqual([['[reddit:upload] failed', { status: 400, code: undefined }]])
    const logged = JSON.stringify(warn.mock.calls)
    for (const secret of [...secrets, `localhost:${port}`, 'upload.png', 'hello']) {
      expect(logged).not.toContain(secret)
    }
  })

  it('logs storage that cannot be reached, but not a reader who cancels', async () => {
    await expect(to('http://localhost:1/', chunks())).rejects.toThrow()
    expect(warn.mock.calls).toEqual([['[reddit:upload] failed', {}]])
    warn.mockReset()
    await expect(to(`http://localhost:${port}/`, chunks(), AbortSignal.abort())).rejects.toThrow()
    expect(warn).not.toHaveBeenCalled()
  })

  it('logs nothing for a stored file', async () => {
    reply = { status: 201, body: '' }
    await send()
    expect(warn).not.toHaveBeenCalled()
  })
})

describe('an upload reference', () => {
  const upload = { username: 'me', kind: 'image' as const, assetId: 'a1', url: 'https://x/y' }

  it('gives back what was sealed, to the same reader only', async () => {
    const reference = await sealUpload(upload)
    await expect(unsealUpload(reference, 'me')).resolves.toMatchObject(upload)
    await expect(unsealUpload(reference, 'someone')).resolves.toBeNull()
  })

  it('refuses a forged or foreign seal', async () => {
    await expect(unsealUpload('https://evil.example/x.png', 'me')).resolves.toBeNull()
    const session = await sealData({ username: 'me' }, { password: env.SESSION_SECRET })
    await expect(unsealUpload(session, 'me')).resolves.toBeNull()
    const reference = await sealUpload(upload)
    const at = 40
    const swapped = reference[at] === 'A' ? 'B' : 'A'
    const tampered = reference.slice(0, at) + swapped + reference.slice(at + 1)
    await expect(unsealUpload(tampered, 'me')).resolves.toBeNull()
  })
})
