// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createUploads, sendFile } from '@/lib/browser/media-uploads'
import { takeFrame } from '@/lib/browser/video-poster'
import { GALLERY_MAX, IMAGE_MAX_BYTES } from '@/lib/post-form'

const all = { images: true, videos: true, galleries: true }
const image = (name = 'a.png', size = 10) =>
  sized(new File(['x'], name, { type: 'image/png' }), size)
const video = () => sized(new File(['x'], 'v.mp4', { type: 'video/mp4' }), 10)
function sized(file: File, size: number) {
  Object.defineProperty(file, 'size', { value: size })
  return file
}

const prepare = vi.fn(async () => ({ ok: true as const, data: undefined }))
const frame = async () => new Blob(['f'], { type: 'image/jpeg' })

/** Uploads whose sends are answered by hand. */
function held() {
  const sends: {
    resolve: (asset: string) => void
    reject: (error: Error) => void
    progress: (percent: number) => void
    signal: AbortSignal
  }[] = []
  const send = vi.fn(
    (_: Blob, progress: (percent: number) => void, signal: AbortSignal) =>
      new Promise<string>((resolve, reject) => sends.push({ resolve, reject, progress, signal })),
  )
  return { sends, uploads: createUploads({ prepare, send, frame }) }
}

const tick = () => new Promise((resolve) => setTimeout(resolve))

afterEach(() => {
  vi.unstubAllGlobals()
  prepare.mockClear()
})

describe('the uploads of a new post', () => {
  it('sends two at a time, after making the session fresh, and tells listeners', async () => {
    const { sends, uploads } = held()
    const listener = vi.fn()
    const stop = uploads.subscribe(listener)
    uploads.add([image('a.png'), image('b.png'), image('c.png')], all)
    await tick()
    expect(sends).toHaveLength(2)
    expect(prepare).toHaveBeenCalledTimes(2)
    sends[0]!.progress(40)
    expect(uploads.get().items[0]!.progress).toBe(40)
    sends[0]!.resolve('ref-a')
    await tick()
    expect(uploads.get().items[0]).toMatchObject({ status: 'done', asset: 'ref-a' })
    expect(uploads.get().announcement).toBe('a.png uploaded.')
    expect(sends).toHaveLength(3)
    expect(listener).toHaveBeenCalled()
    stop()
  })

  it('keeps a failure at its file, and tries it again', async () => {
    const { sends, uploads } = held()
    uploads.add([image()], all)
    await tick()
    sends[0]!.reject(new Error('Too large.'))
    await tick()
    expect(uploads.get().items[0]).toMatchObject({ status: 'error', error: 'Too large.' })
    uploads.retry(uploads.get().items[0]!.id)
    await tick()
    sends[1]!.resolve('ref')
    await tick()
    expect(uploads.get().items[0]).toMatchObject({ status: 'done', error: undefined })
  })

  it('sends nothing when the session has ended', async () => {
    const send = vi.fn()
    const uploads = createUploads({
      prepare: async () => ({ ok: false, error: { code: 'SIGNED_OUT', message: 'Sign in.' } }),
      send,
    })
    uploads.add([image()], all)
    await tick()
    expect(send).not.toHaveBeenCalled()
    expect(uploads.get().items[0]).toMatchObject({ status: 'error', error: 'Sign in.' })
  })

  it("words a dropped connection itself, without the browser's own message", async () => {
    const send = vi.fn()
    const uploads = createUploads({
      prepare: async () => {
        throw new TypeError('Failed to fetch')
      },
      send,
    })
    uploads.add([image()], all)
    await tick()
    expect(send).not.toHaveBeenCalled()
    expect(uploads.get().items[0]).toMatchObject({
      status: 'error',
      error: "Couldn't reach the server. Try again.",
    })
  })

  it('cancels an upload that is removed, and one still waiting is never sent', async () => {
    const { sends, uploads } = held()
    uploads.add([image('a.png'), image('b.png'), image('c.png')], all)
    await tick()
    const [a, , c] = uploads.get().items
    uploads.remove(c!.id)
    uploads.remove(a!.id)
    expect(sends[0]!.signal.aborted).toBe(true)
    sends[0]!.reject(new Error('aborted'))
    await tick()
    expect(sends).toHaveLength(2)
    expect(uploads.get().items.map((item) => item.name)).toEqual(['b.png'])
    uploads.remove('nothing')
    uploads.clear()
    expect(uploads.get().items).toEqual([])
    expect(sends[1]!.signal.aborted).toBe(true)
  })

  it('reorders and captions a gallery', () => {
    const { uploads } = held()
    uploads.add([image('a.png'), image('b.png')], all)
    const [a, b] = uploads.get().items
    uploads.move(b!.id, -1)
    expect(uploads.get().items.map((item) => item.name)).toEqual(['b.png', 'a.png'])
    expect(uploads.get().announcement).toBe('b.png moved to 1 of 2.')
    uploads.move(b!.id, -1)
    uploads.move(a!.id, 1)
    expect(uploads.get().items.map((item) => item.name)).toEqual(['b.png', 'a.png'])
    uploads.caption(a!.id, 'Hello')
    expect(uploads.get().items[1]!.caption).toBe('Hello')
  })

  it.each([
    [[sized(new File(['x'], 'a.svg', { type: 'image/svg+xml' }), 1)], all, /use a PNG/],
    [[image('big.png', IMAGE_MAX_BYTES + 1)], all, /over 20 MB/],
    [[image('none.png', 0)], all, /is empty/],
    [[image()], { ...all, images: false }, /images aren't allowed/],
    [[video()], { ...all, videos: false }, /videos aren't allowed/],
    [[image(), video()], all, /one video, or images/],
    [[video(), image()], all, /one video, or images/],
    [[image(), image('b.png')], { ...all, galleries: false }, /only one image/],
    [Array.from({ length: GALLERY_MAX + 1 }, () => image()), all, /up to 20 images/],
  ])('says why a file is not taken (%#)', (files, allowed, reason) => {
    const { uploads } = held()
    uploads.add(files, allowed)
    expect(uploads.get().rejected).toHaveLength(1)
    expect(uploads.get().rejected[0]).toMatch(reason)
  })

  it('uploads a frame of a video as its poster, and drops it with the video', async () => {
    const { sends, uploads } = held()
    uploads.add([video()], all)
    await tick()
    expect(sends).toHaveLength(2)
    expect(uploads.get().poster?.status).toBe('uploading')
    sends[1]!.resolve('poster-ref')
    await tick()
    expect(uploads.get().poster).toMatchObject({ status: 'done', asset: 'poster-ref' })
    uploads.remove(uploads.get().items[0]!.id)
    expect(uploads.get().poster).toBeNull()
  })

  it('asks for a picture when no frame can be taken, and takes it', async () => {
    const send = vi.fn(async () => 'ref')
    const uploads = createUploads({
      prepare,
      send,
      frame: async () => {
        throw new Error('cannot')
      },
    })
    uploads.add([video()], all)
    await tick()
    expect(uploads.get().poster?.status).toBe('needed')
    uploads.setPoster(video())
    expect(uploads.get().rejected[0]).toMatch(/poster must be an image/)
    uploads.setPoster(image('p.png'))
    await tick()
    expect(uploads.get().poster).toMatchObject({ status: 'done', asset: 'ref' })
  })

  it.each([
    [false, 'needed'],
    [true, 'error'],
  ])('shows a poster that did not upload (own picture: %s)', async (own, status) => {
    const uploads = createUploads({
      prepare,
      send: async () => {
        throw 'no'
      },
      frame,
    })
    if (own) uploads.setPoster(image())
    else uploads.add([video()], all)
    await tick()
    expect(uploads.get().poster).toMatchObject({ status })
  })

  it('leaves a removed video out, even when its frame arrives late', async () => {
    let take: (blob: Blob) => void = () => {}
    const uploads = createUploads({
      prepare,
      send: () => new Promise(() => {}),
      frame: () => new Promise((resolve) => (take = resolve)),
    })
    uploads.add([video()], all)
    uploads.remove(uploads.get().items[0]!.id)
    take(new Blob())
    await tick()
    expect(uploads.get().poster).toBeNull()
  })
})

class Request extends EventTarget {
  static last: Request
  upload = new EventTarget()
  responseText = ''
  sent?: Blob
  headers: Record<string, string> = {}
  open = vi.fn()
  constructor() {
    super()
    Request.last = this
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value
  }
  send(body: Blob) {
    this.sent = body
  }
  abort() {
    this.dispatchEvent(new Event('abort'))
  }
  finish(text: string) {
    this.responseText = text
    this.dispatchEvent(new Event('load'))
  }
}

describe('sendFile', () => {
  const start = (signal = new AbortController().signal) => {
    vi.stubGlobal('XMLHttpRequest', Request)
    const progress = vi.fn()
    return { progress, sent: sendFile(image(), progress, signal) }
  }

  it('posts the file to this site and reports its progress', async () => {
    const { progress, sent } = start()
    Request.last.upload.dispatchEvent(
      Object.assign(new Event('progress'), { lengthComputable: true, loaded: 1, total: 4 }),
    )
    Request.last.finish('{"ok":true,"data":{"asset":"ref"}}')
    await expect(sent).resolves.toBe('ref')
    expect(progress).toHaveBeenCalledWith(25)
    expect(Request.last.open).toHaveBeenCalledWith('POST', '/api/upload')
    expect(Request.last.headers).toEqual({ 'Content-Type': 'image/png' })
  })

  it.each([
    ['{"ok":false,"error":{"message":"No."}}', 'No.'],
    ['<html>502</html>', "didn't go through"],
  ])('rejects %s', async (text, message) => {
    const { sent } = start()
    Request.last.finish(text)
    await expect(sent).rejects.toThrow(message)
  })

  it('rejects when cancelled, before or during', async () => {
    const controller = new AbortController()
    const during = start(controller.signal)
    controller.abort()
    await expect(during.sent).rejects.toThrow()
    await expect(start(controller.signal).sent).rejects.toThrow('Cancelled')
  })
})

describe('takeFrame', () => {
  function videoElement(size = 100) {
    const video = document.createElement('video')
    Object.defineProperties(video, {
      videoWidth: { value: size },
      videoHeight: { value: size },
      duration: { value: 10 },
      currentTime: {
        set: () => {
          video.dispatchEvent(new Event('seeked'))
        },
      },
    })
    video.load = () => {}
    return video
  }

  function stub(video: HTMLVideoElement, blob: Blob | null) {
    const make = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag === 'video') return video
      const element = make(tag)
      if (element instanceof HTMLCanvasElement) {
        element.getContext = (() => ({ drawImage: () => {} })) as never
        element.toBlob = (done) => done(blob)
      }
      return element
    })
  }

  it('draws a frame from a moment in', async () => {
    const video = videoElement()
    const picture = new Blob(['j'])
    stub(video, picture)
    const taken = takeFrame(new Blob(['v']))
    video.dispatchEvent(new Event('loadeddata'))
    await expect(taken).resolves.toBe(picture)
  })

  it.each([
    [0, new Blob()],
    [100, null],
  ])('rejects a video it cannot draw (width %i)', async (size, blob) => {
    const video = videoElement(size)
    stub(video, blob)
    const taken = takeFrame(new Blob(['v']))
    video.dispatchEvent(new Event('loadeddata'))
    await expect(taken).rejects.toThrow('No frame')
  })

  it('rejects on a decode error, or when nothing happens', async () => {
    const video = videoElement()
    stub(video, null)
    const failed = takeFrame(new Blob(['v']))
    video.dispatchEvent(new Event('error'))
    await expect(failed).rejects.toThrow()
    await expect(takeFrame(new Blob(['v']), 5)).rejects.toThrow()
  })
})

describe('merging the files of another form', () => {
  it('sends an unfinished one for itself, and keeps a finished or failed one as it is', async () => {
    const other = held()
    other.uploads.add([image('a.png'), image('b.png'), image('c.png')], all)
    await tick()
    other.sends[0]!.resolve('ref-a')
    other.sends[1]!.reject(new Error('No.'))
    await tick()
    const own = held()
    own.uploads.add([image('d.png')], all)
    await tick()
    expect(own.uploads.has(other.uploads)).toBe(false)
    own.uploads.merge(other.uploads, all)
    await tick()
    expect(own.uploads.get().items.map((item) => [item.name, item.status])).toEqual([
      ['d.png', 'uploading'],
      ['a.png', 'done'],
      ['b.png', 'error'],
      ['c.png', 'uploading'],
    ])
    // Its own file and the unfinished one.
    expect(own.sends).toHaveLength(2)
    // A file removed since has still been here.
    own.uploads.remove(own.uploads.get().items[1]!.id)
    expect(own.uploads.has(other.uploads)).toBe(true)
  })
})
