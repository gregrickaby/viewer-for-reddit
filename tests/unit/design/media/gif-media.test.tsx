// @vitest-environment happy-dom

import { Activity } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getToggleLabel, GifMedia } from '@/components/design/media/gif-media'

interface Change {
  intersectionRatio: number
  isIntersecting: boolean
}
interface Watcher {
  callback: (changes: Change[]) => void
  disconnect: ReturnType<typeof vi.fn>
  options: IntersectionObserverInit
}
const watchers: Watcher[] = []
let reduced = false
const mediaListeners = new Set<() => void>()
const play = vi.fn(() => Promise.resolve())
const pause = vi.fn()
const load = vi.fn()

beforeEach(() => {
  watchers.length = 0
  reduced = false
  mediaListeners.clear()
  play.mockReset().mockImplementation(() => Promise.resolve())
  pause.mockReset()
  load.mockReset()
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      disconnect = vi.fn()
      constructor(callback: Watcher['callback'], options: IntersectionObserverInit) {
        watchers.push({ callback, disconnect: this.disconnect, options })
      }
      observe() {}
    },
  )
  vi.stubGlobal('matchMedia', (query: string) => ({
    addEventListener: (_type: string, listener: () => void) => mediaListeners.add(listener),
    get matches() {
      return query.includes('reduce') && reduced
    },
    removeEventListener: (_type: string, listener: () => void) => mediaListeners.delete(listener),
  }))
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause)
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(load)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const margin = (value: string) => watchers.filter((w) => w.options.rootMargin === value)
const halfVisible = () => watchers.filter((w) => w.options.threshold !== undefined)

function setNear(isIntersecting: boolean) {
  act(() => {
    // The 600px watcher reports entering; the two-screen watcher reports leaving.
    const watcher = isIntersecting ? margin('600px 0px').at(-1)! : margin('200% 0px').at(-1)!
    watcher.callback([{ intersectionRatio: isIntersecting ? 1 : 0, isIntersecting }])
  })
}

function see(ratio: number) {
  act(() =>
    halfVisible()
      .at(-1)!
      .callback([{ intersectionRatio: ratio, isIntersecting: ratio > 0 }]),
  )
}

/** Fires the media events a real video fires, since happy-dom plays nothing. */
function reportPlaying(video: HTMLVideoElement) {
  fireEvent(video, new Event('play'))
}

function setReduced(value: boolean) {
  reduced = value
  act(() => mediaListeners.forEach((listener) => listener()))
}

function clip() {
  return render(
    <GifMedia alt="A looping clip" clip="/clip.mp4" height={9} poster="/still.jpg" width={16} />,
  )
}

describe('GifMedia', () => {
  it('names the control by what a press does', () => {
    expect(getToggleLabel(true)).toBe('Pause GIF')
    expect(getToggleLabel(false)).toBe('Play GIF')
  })

  it('is a muted inline loop with no controls, and has no file until it nears the screen', () => {
    const { container } = clip()
    const video = container.querySelector('video')!
    expect(video.muted).toBe(true)
    expect(video.loop).toBe(true)
    expect(video.controls).toBe(false)
    expect(video.hasAttribute('playsinline')).toBe(true)
    // The still is a lazy picture behind the video, never the video's own poster, which a hidden video downloads.
    expect(video.hasAttribute('poster')).toBe(false)
    const still = container.querySelector('img')!
    expect(still.getAttribute('src')).toBe('/still.jpg')
    expect(still.getAttribute('loading')).toBe('lazy')
    expect(still.getAttribute('alt')).toBe('')
    expect(still.compareDocumentPosition(video) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(video.hasAttribute('src')).toBe(false)
    setNear(true)
    expect(video.getAttribute('src')).toBe('/clip.mp4')
  })

  it('keeps the clip transparent and the still showing until the first playing event, then undoes both on release', () => {
    const { container } = clip()
    const box = container.firstElementChild!
    const video = container.querySelector('video')!
    setNear(true)
    see(1)
    // A first frame can paint before any play, and the still may not match its shape.
    fireEvent(video, new Event('loadeddata'))
    expect(box.hasAttribute('data-live')).toBe(false)
    fireEvent(video, new Event('playing'))
    expect(box.hasAttribute('data-live')).toBe(true)
    setNear(false)
    expect(box.hasAttribute('data-live')).toBe(false)
    setNear(true)
    expect(box.hasAttribute('data-live')).toBe(false)
  })

  it('draws no still when there is no poster', () => {
    const { container } = render(
      <GifMedia alt="A looping clip" clip="/clip.mp4" height={9} width={16} />,
    )
    expect(container.querySelector('img')).toBeNull()
  })

  it('plays only while near and at least half visible', () => {
    clip()
    see(0.6)
    expect(play).not.toHaveBeenCalled()
    setNear(true)
    expect(play).toHaveBeenCalledTimes(1)
    pause.mockClear()
    see(0.3)
    expect(pause).toHaveBeenCalled()
  })

  it('lets go of the file far from the screen, and a pause survives coming back', () => {
    const { container } = clip()
    const video = container.querySelector('video')!
    setNear(true)
    see(1)
    reportPlaying(video)
    fireEvent.click(screen.getByRole('button', { name: 'Pause GIF' }))
    expect(screen.getByRole('button', { name: 'Play GIF' })).toBeTruthy()
    setNear(false)
    expect(video.hasAttribute('src')).toBe(false)
    expect(load).toHaveBeenCalled()
    expect(container.querySelector('img')!.getAttribute('src')).toBe('/still.jpg')
    play.mockClear()
    setNear(true)
    expect(video.getAttribute('src')).toBe('/clip.mp4')
    expect(play).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Play GIF' })).toBeTruthy()
  })

  it('reads "Play GIF" when the browser refuses to play, and one press plays it', async () => {
    play.mockImplementationOnce(() => Promise.reject(new Error('NotAllowedError')))
    const { container } = clip()
    const video = container.querySelector('video')!
    setNear(true)
    see(1)
    await act(async () => {})
    expect(screen.getByRole('button', { name: 'Play GIF' })).toBeTruthy()
    play.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Play GIF' }))
    expect(play).toHaveBeenCalledTimes(1)
    reportPlaying(video)
    expect(screen.getByRole('button', { name: 'Pause GIF' })).toBeTruthy()
  })

  it('ignores an aborted play() that scrolling away cut short', async () => {
    play.mockImplementationOnce(() => Promise.reject(new DOMException('interrupted', 'AbortError')))
    clip()
    setNear(true)
    see(1)
    await act(async () => {})
    expect(screen.getByRole('button', { name: 'Pause GIF' }).querySelector('svg')).toBeNull()
  })

  it('still counts any other play() error as a refusal', async () => {
    play.mockImplementationOnce(() =>
      Promise.reject(new DOMException('no source', 'NotSupportedError')),
    )
    clip()
    setNear(true)
    see(1)
    await act(async () => {})
    expect(screen.getByRole('button', { name: 'Play GIF' })).toBeTruthy()
  })

  it('ignores an aborted play() from a press too', async () => {
    clip()
    setNear(true)
    see(1)
    fireEvent.click(screen.getByRole('button', { name: 'Pause GIF' }))
    play.mockImplementationOnce(() => Promise.reject(new DOMException('x', 'AbortError')))
    fireEvent.click(screen.getByRole('button', { name: 'Play GIF' }))
    await act(async () => {})
    expect(screen.getByRole('button', { name: 'Pause GIF' })).toBeTruthy()
  })

  it('follows the video when the browser stops it, with no pressed state', () => {
    const { container } = clip()
    const video = container.querySelector('video')!
    setNear(true)
    see(1)
    reportPlaying(video)
    const button = screen.getByRole('button', { name: 'Pause GIF' })
    expect(button.hasAttribute('aria-pressed')).toBe(false)
    expect(button.textContent).toBe('GIF')
    fireEvent(video, new Event('pause'))
    expect(screen.getByRole('button', { name: 'Play GIF' }).querySelector('svg')).not.toBeNull()
  })

  it('shows no play triangle while a clip scrolls into view', () => {
    const { container } = clip()
    setNear(true)
    see(1)
    expect(container.querySelector('button svg')).toBeNull()
    expect(screen.getByRole('button', { name: 'Pause GIF' })).toBeTruthy()
  })

  it('starts only once visible when played again out of view', () => {
    const { container } = clip()
    const video = container.querySelector('video')!
    setNear(true)
    see(1)
    reportPlaying(video)
    fireEvent.click(screen.getByRole('button', { name: 'Pause GIF' }))
    see(0.3)
    play.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Play GIF' }))
    expect(play).not.toHaveBeenCalled()
    see(0.8)
    expect(play).toHaveBeenCalledTimes(1)
    see(0.3)
    expect(pause).toHaveBeenCalled()
  })

  it('lets go of the file when its page is hidden, and loads it again when shown', () => {
    const tree = (mode: 'hidden' | 'visible') => (
      <Activity mode={mode}>
        <GifMedia alt="Clip" clip="/clip.mp4" height={9} poster="/still.jpg" width={16} />
      </Activity>
    )
    const { container, rerender } = render(tree('visible'))
    const video = container.querySelector('video')!
    setNear(true)
    see(1)
    expect(video.getAttribute('src')).toBe('/clip.mp4')
    pause.mockClear()
    load.mockClear()
    rerender(tree('hidden'))
    expect(pause).toHaveBeenCalled()
    expect(video.hasAttribute('src')).toBe(false)
    expect(load).toHaveBeenCalled()
    rerender(tree('visible'))
    expect(video.hasAttribute('src')).toBe(false)
    setNear(true)
    expect(video.getAttribute('src')).toBe('/clip.mp4')
  })

  it('lets go of the file on unmount', () => {
    const { container, unmount } = clip()
    const video = container.querySelector('video')!
    setNear(true)
    load.mockClear()
    unmount()
    expect(video.hasAttribute('src')).toBe(false)
    expect(load).toHaveBeenCalled()
  })

  it('stays on its poster under reduced motion until the reader presses play', () => {
    reduced = true
    clip()
    setNear(true)
    see(1)
    expect(play).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Play GIF' }))
    expect(play).toHaveBeenCalled()
  })

  it('drops an earlier choice and stops when reduced motion turns on while open', () => {
    const { container } = clip()
    const video = container.querySelector('video')!
    setNear(true)
    see(1)
    reportPlaying(video)
    // A real choice, so that only the reset can bring back the default.
    fireEvent.click(screen.getByRole('button', { name: 'Pause GIF' }))
    fireEvent.click(screen.getByRole('button', { name: 'Play GIF' }))
    expect(screen.getByRole('button', { name: 'Pause GIF' })).toBeTruthy()
    pause.mockClear()
    setReduced(true)
    expect(pause).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Play GIF' })).toBeTruthy()
  })

  it('does not swallow clicks on the picture', () => {
    const onClick = vi.fn()
    const { container } = clip()
    container.addEventListener('click', onClick)
    fireEvent.click(container.querySelector('video')!)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('shows an image GIF moving once near, and its still when stopped', () => {
    const { container } = render(
      <GifMedia alt="Image" height={9} image="/anim.gif" poster="/still.jpg" width={16} />,
    )
    const img = container.querySelector('img')!
    expect(img.getAttribute('src')).toBe('/still.jpg')
    expect(img.getAttribute('loading')).toBe('lazy')
    setNear(true)
    expect(img.getAttribute('src')).toBe('/anim.gif')
    fireEvent.click(screen.getByRole('button', { name: 'Pause GIF' }))
    expect(img.getAttribute('src')).toBe('/still.jpg')
  })

  it('keeps an image GIF with no still empty under reduced motion until pressed', () => {
    reduced = true
    const { container } = render(<GifMedia alt="Image" height={9} image="/anim.gif" width={16} />)
    const img = container.querySelector('img')!
    setNear(true)
    expect(img.hasAttribute('src')).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Play GIF' }))
    expect(img.getAttribute('src')).toBe('/anim.gif')
  })

  it('has a noscript copy that plays the clip, or shows the moving image', () => {
    const server = renderToStaticMarkup(
      <GifMedia alt="Clip" clip="/clip.mp4" height={9} poster="/still.jpg" width={16} />,
    )
    expect(server).toMatch(/<noscript><video[^>]*autoPlay|<noscript><video[^>]*autoplay/i)
    const image = renderToStaticMarkup(
      <GifMedia alt="Image" height={9} image="/anim.gif" poster="/still.jpg" width={16} />,
    )
    expect(image).toMatch(/<noscript><img[^>]*src="\/anim.gif"/)
  })

  it('holds its noscript copy back behind a cover: no autoplay, poster or eager picture', () => {
    const covered = renderToStaticMarkup(
      <GifMedia alt="Clip" clip="/clip.mp4" covered height={9} poster="/still.jpg" width={16} />,
    )
    const video = /<noscript>(<video[^>]*>)/.exec(covered)![1]!
    expect(video).not.toMatch(/autoplay/i)
    expect(video).not.toContain('poster')
    expect(video).toContain('preload="none"')
    expect(video).toContain('controls')
    const image = renderToStaticMarkup(
      <GifMedia alt="Image" covered height={9} image="/anim.gif" width={16} />,
    )
    expect(/<noscript>(<img[^>]*>)/.exec(image)![1]).toContain('loading="lazy"')
    const open = renderToStaticMarkup(
      <GifMedia alt="Clip" clip="/clip.mp4" height={9} poster="/still.jpg" width={16} />,
    )
    expect(/<noscript>(<video[^>]*>)/.exec(open)![1]).not.toContain('preload')
  })

  it('labels the box GIF and stops watching on unmount', () => {
    const { container, unmount } = clip()
    expect(container.textContent).toContain('GIF')
    const mine = [...watchers]
    unmount()
    for (const watcher of mine) expect(watcher.disconnect).toHaveBeenCalled()
  })
})
