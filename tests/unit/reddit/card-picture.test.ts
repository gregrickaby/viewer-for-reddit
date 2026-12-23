import { describe, expect, it, vi } from 'vitest'

import { downloadCardPicture } from '@/lib/reddit/card-picture'

const URL = 'https://preview.redd.it/pic.png'
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function answer(bytes: number[], status = 200) {
  const fetchMock = vi.fn(
    async (_url: string, _init: RequestInit) => new Response(new Uint8Array(bytes), { status }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('a card picture', () => {
  it.each([
    ['image/png', PNG],
    ['image/jpeg', [0xff, 0xd8, 0xff, 0xe0]],
    ['image/gif', [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]],
  ])('is a data URL typed by its bytes: %s', async (type, bytes) => {
    answer(bytes)
    expect(await downloadCardPicture(URL, 100)).toBe(
      `data:${type};base64,${Buffer.from(bytes).toString('base64')}`,
    )
  })

  it('asks for a type that can be drawn, with a time limit and no redirects', async () => {
    const fetchMock = answer(PNG)
    await downloadCardPicture(URL, 100)
    const init = fetchMock.mock.calls[0]![1]
    expect(init.redirect).toBe('error')
    expect(init.signal).toBeInstanceOf(AbortSignal)
    expect(init.headers).toEqual({ Accept: 'image/jpeg, image/png, image/gif' })
  })

  it.each<[string, number[], number?]>([
    ['a WebP', [...Buffer.from('RIFF\0\0\0\0WEBP')]],
    ['not a picture', [...Buffer.from('<html>')]],
    ['a failed download', PNG, 404],
    ['too large', [...PNG, ...new Array<number>(100).fill(0)]],
  ])('is left out when it is %s', async (_, bytes, status) => {
    answer(bytes, status)
    expect(await downloadCardPicture(URL, 100)).toBeNull()
  })

  it('closes the body of a refused download', async () => {
    const cancel = vi.fn()
    const body = new ReadableStream({ cancel })
    vi.stubGlobal('fetch', async () => new Response(body, { status: 404 }))
    expect(await downloadCardPicture(URL, 100)).toBeNull()
    expect(cancel).toHaveBeenCalledOnce()
  })

  it('is left out when the download fails', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('fetch failed')
    })
    expect(await downloadCardPicture(URL, 100)).toBeNull()
  })

  it.each([null, 'https://evil.example/pic.png', 'https://redd.it.evil.example/pic.png'])(
    "is never fetched from %s, which isn't Reddit's",
    async (url) => {
      const fetchMock = answer(PNG)
      expect(await downloadCardPicture(url, 100)).toBeNull()
      expect(fetchMock).not.toHaveBeenCalled()
    },
  )
})
