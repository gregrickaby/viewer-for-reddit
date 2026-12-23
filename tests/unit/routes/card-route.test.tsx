import { NextRequest } from 'next/server'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { GET } from '@/app/api/card/[id]/route'

interface Props {
  title: string
  picture: string | null
}

const mocks = vi.hoisted(() => ({
  getLinkCard: vi.fn(),
  download: vi.fn(),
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
vi.mock('@/lib/reddit/card-picture', () => ({ downloadCardPicture: mocks.download }))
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

const get = (query = '') =>
  GET(new NextRequest(`https://localhost:3000/api/card/abc${query}`), {
    params: Promise.resolve({ id: 'abc' }),
  })

const drawnProps = () =>
  mocks.render.mock.calls.map(([element]) => (element as ReactElement<Props>).props)

function expectGeneral(response: Response) {
  expect(response.status).toBe(307)
  expect(response.headers.get('location')).toBe('/social-share.png')
  expect(response.headers.get('cache-control')).toBe('public, max-age=60')
}

beforeEach(() => {
  mocks.getLinkCard.mockResolvedValue(view)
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
    const response = await get('?shape=wide')
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('public, max-age=60')
    expect(drawnProps()[0]!.picture).toBeNull()
  })

  it('draws again with only the Latin text of the title when drawing fails', async () => {
    mocks.render.mockRejectedValueOnce(new TypeError('fetch failed'))
    expect((await get()).status).toBe(200)
    expect(drawnProps().map(({ title }) => title)).toEqual([view.title, 'Good dog '])
  })

  it('is the general picture when drawing keeps failing', async () => {
    mocks.render.mockRejectedValue(new Error('bad'))
    expectGeneral(await get())
    expect(mocks.warn).toHaveBeenCalledOnce()
  })

  it('does not draw a plain title twice', async () => {
    mocks.getLinkCard.mockResolvedValue({ ...view, title: 'Plain' })
    mocks.render.mockRejectedValue(new Error('bad'))
    expectGeneral(await get())
    expect(mocks.render).toHaveBeenCalledOnce()
  })

  it('gives up on a drawing that never ends', async () => {
    vi.useFakeTimers()
    mocks.getLinkCard.mockResolvedValue({ ...view, title: 'Plain' })
    mocks.render.mockReturnValue(new Promise(() => {}))
    const response = get()
    await vi.advanceTimersByTimeAsync(5000)
    expectGeneral(await response)
  })

  it('draws at most four at once, and frees each place when done', async () => {
    const finish: Array<(png: ArrayBuffer) => void> = []
    mocks.render.mockImplementation(() => new Promise((resolve) => finish.push(resolve)))
    const running = [get(), get(), get(), get()]
    await vi.waitFor(() => expect(finish).toHaveLength(4))
    expectGeneral(await get())
    for (const resolve of finish) resolve(new ArrayBuffer(1))
    await Promise.all(running)
    mocks.render.mockResolvedValue(new ArrayBuffer(1))
    expect((await get()).status).toBe(200)
  })
})
