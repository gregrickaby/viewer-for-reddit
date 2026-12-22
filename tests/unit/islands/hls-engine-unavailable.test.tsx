import { Activity } from 'react'
// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type * as LazyPartModule from '@/components/design/media/lazy-part'
import { loadVideoControls } from '@/components/design/media/video-player'
import type * as EngineModule from '@/components/islands/hls-engine'
import { HlsVideoPlayer } from '@/components/islands/hls-video-player'

const part = vi.hoisted(() => ({ arrived: undefined as unknown, loads: 0 }))
const stream = vi.hoisted(() => ({ ready: undefined as (() => void) | undefined }))

vi.mock('@/components/islands/hls-stream', () => ({
  attachStream: (_video: HTMLVideoElement, _src: string, options: { onReady: () => void }) => {
    stream.ready = options.onReady
    return { destroy: () => {}, setQuality: () => {} }
  },
}))

// Lets a test hand the player an engine that a later try did fetch.
vi.mock('@/components/design/media/lazy-part', async (importOriginal) => {
  const real = await importOriginal<typeof LazyPartModule>()
  const useLazyPart: typeof real.useLazyPart = (lazy, videoRef) => {
    const [loaded, failed] = real.useLazyPart(lazy, videoRef)
    const late = part.arrived && !loaded ? (part.arrived as typeof loaded) : undefined
    return [late ?? loaded, failed]
  }
  // Counts the tries at fetching a part.
  const lazyPart: typeof real.lazyPart = (importer) => {
    const lazy = real.lazyPart(importer)
    const { load } = lazy
    lazy.load = () => {
      part.loads += 1
      return load()
    }
    return lazy
  }
  return { ...real, lazyPart, useLazyPart }
})

// The engine's script can't be fetched.
vi.mock('@/components/islands/hls-engine', () => {
  throw new Error('offline')
})

const HLS = 'https://v.redd.it/x/HLSPlaylist.m3u8'
const MP4 = 'https://v.redd.it/x/CMAF_720.mp4'

beforeAll(async () => {
  await loadVideoControls()
})
afterEach(() => {
  part.arrived = undefined
  stream.ready = undefined
  cleanup()
  vi.restoreAllMocks()
})

function setup(mp4Fallback: string | null) {
  return render(
    <HlsVideoPlayer
      gate={false}
      hls={HLS}
      label="A video"
      mp4Fallback={mp4Fallback}
      preload="none"
    />,
  )
}

describe('a player whose engine cannot be fetched', () => {
  it('plays the MP4', async () => {
    const view = setup(MP4)
    const video = view.container.querySelector('video')!
    await vi.waitFor(() => expect(video.getAttribute('src')).toBe(MP4))
    expect(view.queryByText('No audio')).not.toBeNull()
  })

  it('brings the stream back, where it was and as loud, when a later try fetches the engine', async () => {
    const view = setup(MP4)
    const video = view.container.querySelector('video')!
    await vi.waitFor(() => expect(video.getAttribute('src')).toBe(MP4))
    // A media element as a browser has it: its events come later, and a load starts over.
    let paused = false
    Object.defineProperty(video, 'paused', { get: () => paused })
    const later = (type: string) => queueMicrotask(() => video.dispatchEvent(new Event(type)))
    const play = vi.spyOn(video, 'play').mockImplementation(async () => {
      paused = false
      later('play')
    })
    vi.spyOn(video, 'pause').mockImplementation(() => {
      paused = true
      later('pause')
    })
    vi.spyOn(video, 'load').mockImplementation(() => {
      video.currentTime = 0
    })
    video.currentTime = 30
    video.volume = 0.8
    video.muted = false
    const actual = await vi.importActual<typeof EngineModule>('@/components/islands/hls-engine')
    part.arrived = actual.HlsEngine
    await act(async () => {
      view.rerender(
        <HlsVideoPlayer gate={false} hls={HLS} label="A video" mp4Fallback={MP4} preload="none" />,
      )
    })
    await vi.waitFor(() => expect(stream.ready).toBeDefined())
    expect(video.getAttribute('src')).toBeNull()
    await act(async () => stream.ready!())
    expect(video.currentTime).toBe(30)
    expect(play).toHaveBeenCalled()
    expect(paused).toBe(false)
    expect(video.volume).toBe(0.8)
    expect(video.muted).toBe(false)
  })

  it('plays the MP4 for a press made while the engine was being fetched', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    const view = setup(MP4)
    const video = view.container.querySelector('video')!
    fireEvent.play(video)
    expect(video.getAttribute('src')).toBeNull()
    await vi.waitFor(() => expect(video.getAttribute('src')).toBe(MP4))
    expect(play).toHaveBeenCalled()
  })

  it('does not start again on return for a press the MP4 already took', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    const page = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <HlsVideoPlayer gate={false} hls={HLS} label="A video" mp4Fallback={MP4} preload="none" />
      </Activity>
    )
    const view = render(page('visible'))
    const video = view.container.querySelector('video')!
    await vi.waitFor(() => expect(video.getAttribute('src')).toBe(MP4))
    fireEvent.play(video)
    play.mockClear()
    await act(async () => view.rerender(page('hidden')))
    await act(async () => view.rerender(page('visible')))
    expect(play).not.toHaveBeenCalled()
  })

  it('drops a waiting press when the row or gate around it closes', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    const view = render(
      <details open>
        <summary>Show</summary>
        <HlsVideoPlayer gate={false} hls={HLS} label="A video" mp4Fallback={MP4} preload="none" />
      </details>,
    )
    const video = view.container.querySelector('video')!
    fireEvent.play(video)
    const details = view.container.querySelector('details')!
    details.open = false
    fireEvent(details, new Event('toggle'))
    await vi.waitFor(() => expect(video.getAttribute('src')).toBe(MP4))
    expect(play).not.toHaveBeenCalled()
  })

  it('says so, and Try again fetches the engine and asks to play, when there is no MP4', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    setup(null)
    await act(async () => {})
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy())
    const before = part.loads
    await act(async () => {
      screen.getByRole('button', { name: 'Try again' }).click()
    })
    expect(part.loads).toBe(before + 1)
    expect(play).toHaveBeenCalled()
  })
})
