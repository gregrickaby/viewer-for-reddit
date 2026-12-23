import { NextRequest } from 'next/server'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { GET } from '@/app/api/card/[id]/route'
import { clearProcessMaps } from '@/lib/reddit/process-map'

interface Props {
  title: string
  picture: string | null
}

const mocks = vi.hoisted(() => ({
  getLinkCard: vi.fn(),
  download: vi.fn(),
  emoji: vi.fn(),
  render: vi.fn(),
  warn: vi.fn(),
}))

vi.mock('next/og', () => ({
  ImageResponse: class {
    element: unknown
    constructor(element: unknown) {
      this.element = element
    }
    arrayBuffer() {
      return mocks.render(this.element)
    }
  },
}))
vi.mock('@/lib/reddit/link-card', () => ({ getLinkCard: mocks.getLinkCard }))
vi.mock('@/lib/reddit/card-picture', () => ({
  downloadCardPicture: mocks.download,
  downloadBytes: mocks.emoji,
}))
vi.mock('@/lib/logger', () => ({ logger: { warn: mocks.warn } }))

const view = {
  title: 'Good dog \u{1F436}',
  community: 'pics',
  score: 1,
  numComments: 2,
  isVideo: false,
  picture: { src: 'https://i.redd.it/a.png', width: 1, height: 1 },
  communityIcon: null,
}

const get = (query = '', id = 'abc') =>
  GET(new NextRequest(`https://localhost:3000/api/card/${id}${query}`), {
    params: Promise.resolve({ id }),
  })

const maxAge = (response: Response) =>
  Number(response.headers.get('cache-control')!.split('max-age=')[1])

/** Draws that wait to be finished by hand. */
function heldDraws() {
  const draws: Array<{ finish: (png: ArrayBuffer) => void; fail: (error: Error) => void }> = []
  mocks.render.mockImplementation(() => new Promise((finish, fail) => draws.push({ finish, fail })))
  return draws
}

const drawnProps = () =>
  mocks.render.mock.calls.map(([element]) => (element as ReactElement<Props>).props)

function expectGeneral(response: Response) {
  expect(response.status).toBe(307)
  expect(response.headers.get('location')).toBe('/social-share.png')
  expect(response.headers.get('cache-control')).toBe('public, max-age=60')
}

beforeEach(() => {
  // Only the clock is faked, so a saved picture's remaining life is exact.
  vi.useFakeTimers({ toFake: ['Date'] })
  clearProcessMaps('card-pictures')
  mocks.getLinkCard.mockResolvedValue(view)
  mocks.emoji.mockResolvedValue({ status: 200, bytes: Buffer.from('<svg />') })
  mocks.download.mockImplementation(async (url) => (url ? 'data:image/png;base64,cGlj' : null))
  mocks.render.mockImplementation(async () => new TextEncoder().encode('png').buffer)
})

afterEach(() => {
  vi.useRealTimers()
  vi.resetAllMocks()
})

describe('GET /api/card/[id]', () => {
  it('answers with a PNG kept for 30 minutes and never indexed', async () => {
    const response = await get()
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(response.headers.get('cache-control')).toBe('public, max-age=1800')
    expect(response.headers.get('x-robots-tag')).toBe('noindex')
    expect(await response.text()).toBe('png')
  })

  it('draws without a picture that failed to download, and keeps that for a minute', async () => {
    mocks.download.mockResolvedValue(null)
    // The title shown instead is checked like any other: this emoji has no picture.
    mocks.emoji.mockResolvedValue({ status: 404, bytes: null })
    const response = await get('?shape=wide')
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('public, max-age=60')
    expect(drawnProps()[0]).toMatchObject({ picture: null, title: 'Good dog ' })
  })

  it('draws again without the emoji when drawing fails', async () => {
    mocks.getLinkCard.mockResolvedValue({ ...view, picture: null })
    mocks.render.mockRejectedValueOnce(new TypeError('fetch failed'))
    expect((await get()).status).toBe(200)
    expect(drawnProps().map(({ title }) => title)).toEqual([view.title, 'Good dog '])
  })

  it('is the general picture when drawing keeps failing', async () => {
    mocks.getLinkCard.mockResolvedValue({ ...view, picture: null })
    mocks.render.mockRejectedValue(new Error('bad'))
    const response = await get()
    // The general card, kept for 1 minute.
    expectGeneral(response)
    expect(mocks.render).toHaveBeenCalledTimes(2)
    expect(mocks.warn).toHaveBeenCalledOnce()
  })

  it('does not draw a card with a picture again, since it shows no title', async () => {
    mocks.render.mockRejectedValue(new Error('bad'))
    expectGeneral(await get())
    expect(mocks.render).toHaveBeenCalledOnce()
  })

  it('does not draw a plain title twice', async () => {
    mocks.getLinkCard.mockResolvedValue({ ...view, title: 'Plain', picture: null })
    mocks.render.mockRejectedValue(new Error('bad'))
    expectGeneral(await get())
    expect(mocks.render).toHaveBeenCalledOnce()
  })

  it('gives up on a drawing that never ends', async () => {
    vi.useFakeTimers()
    mocks.getLinkCard.mockResolvedValue({ ...view, title: 'Plain' })
    const draws = heldDraws()
    const response = get()
    await vi.advanceTimersByTimeAsync(5000)
    expectGeneral(await response)
    draws[0]!.finish(new ArrayBuffer(1))
  })

  it('draws at most four at once, and frees each place when done', async () => {
    const draws = heldDraws()
    const running = ['a', 'b', 'c', 'd'].map((id) => get('', id))
    await vi.waitFor(() => expect(draws).toHaveLength(4))
    expectGeneral(await get('', 'e'))
    for (const { finish } of draws) finish(new ArrayBuffer(1))
    await Promise.all(running)
    mocks.render.mockResolvedValue(new ArrayBuffer(1))
    expect((await get('', 'e')).status).toBe(200)
  })

  it.each(['finishes', 'fails'])(
    'keeps the place of a drawing that timed out until it %s, and does not retry it',
    async (end) => {
      vi.useFakeTimers()
      // Only a title card is ever drawn again.
      mocks.getLinkCard.mockResolvedValue({ ...view, picture: null })
      const draws = heldDraws()
      const running = ['a', 'b', 'c', 'd'].map((id) => get('', id))
      await vi.advanceTimersByTimeAsync(5000)
      for (const response of await Promise.all(running)) expectGeneral(response)
      expect(mocks.render).toHaveBeenCalledTimes(4)
      expectGeneral(await get('', 'e'))
      expect(mocks.render).toHaveBeenCalledTimes(4)

      for (const { finish, fail } of draws) {
        if (end === 'finishes') finish(new ArrayBuffer(1))
        else fail(new Error('late'))
      }
      await vi.advanceTimersByTimeAsync(0)
      mocks.render.mockResolvedValue(new ArrayBuffer(1))
      expect((await get('', 'f')).status).toBe(200)
    },
  )

  it('keeps a card drawn without the emoji it could not download for a minute', async () => {
    mocks.getLinkCard.mockResolvedValue({ ...view, picture: null })
    mocks.render.mockRejectedValueOnce(new TypeError('fetch failed'))
    expect(maxAge(await get())).toBe(60)
    vi.setSystemTime(Date.now() + 61_000)
    expect(maxAge(await get())).toBe(1800)
  })

  it('is the general picture when no title is left and there is no picture', async () => {
    mocks.getLinkCard.mockResolvedValue({ ...view, title: '\u{1F436} \u{1F415}', picture: null })
    mocks.render.mockRejectedValueOnce(new TypeError('fetch failed'))
    expectGeneral(await get())
    expect(mocks.render).toHaveBeenCalledOnce()
  })
})

describe('a saved card picture', () => {
  it('is drawn once for everyone who asks at once, and for later requests', async () => {
    const responses = await Promise.all([get(), get(), get(), get(), get()])
    for (const response of [...responses, await get()]) expect(await response.text()).toBe('png')
    expect(mocks.render).toHaveBeenCalledOnce()
    expect(mocks.download).toHaveBeenCalledTimes(2)
  })

  it('is saved for each shape', async () => {
    await get()
    await get('?shape=wide')
    await get('?shape=wide')
    expect(mocks.render).toHaveBeenCalledTimes(2)
  })

  it('is promised for no longer than it has left, then drawn again', async () => {
    await get()
    vi.setSystemTime(Date.now() + 29 * 60_000)
    expect(maxAge(await get())).toBe(60)
    expect(mocks.render).toHaveBeenCalledOnce()
    vi.setSystemTime(Date.now() + 61_000)
    expect(maxAge(await get())).toBe(1800)
    expect(mocks.render).toHaveBeenCalledTimes(2)
  })

  it('that failed is not drawn again for a minute', async () => {
    mocks.getLinkCard.mockResolvedValue({ ...view, title: 'Plain' })
    mocks.render.mockRejectedValue(new Error('bad'))
    expectGeneral(await get())
    vi.setSystemTime(Date.now() + 30_000)
    expect(maxAge(await get())).toBe(30)
    expect(mocks.render).toHaveBeenCalledOnce()
    vi.setSystemTime(Date.now() + 31_000)
    mocks.render.mockResolvedValue(new ArrayBuffer(1))
    expect((await get()).status).toBe(200)
  })

  it('is never shown once the post gets the general card', async () => {
    await get()
    mocks.getLinkCard.mockResolvedValue('general')
    expectGeneral(await get())
  })

  it('is drawn again when the card it shows was read again', async () => {
    await get()
    mocks.getLinkCard.mockResolvedValue({ ...view, picture: null })
    await get()
    expect(drawnProps().at(-1)!.picture).toBeNull()
    expect(mocks.render).toHaveBeenCalledTimes(2)
  })

  it('is dropped, oldest first, past 200 pictures', async () => {
    for (let index = 0; index <= 200; index++) await get('', `p${index}`)
    await get('', 'p200')
    expect(mocks.render).toHaveBeenCalledTimes(201)
    await get('', 'p0')
    expect(mocks.render).toHaveBeenCalledTimes(202)
  })

  it('is dropped, least recently asked for first, past 64 MiB', async () => {
    mocks.render.mockImplementation(async () => new ArrayBuffer(20 * 1024 * 1024))
    for (const id of ['a', 'b', 'c', 'a', 'd']) await get('', id)
    expect(mocks.render).toHaveBeenCalledTimes(4)
    await get('', 'a')
    expect(mocks.render).toHaveBeenCalledTimes(4)
    await get('', 'b')
    expect(mocks.render).toHaveBeenCalledTimes(5)
  })
})
