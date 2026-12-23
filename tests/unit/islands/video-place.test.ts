// @vitest-environment happy-dom
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useMarkPostOpen } from '@/components/islands/post-open'
import {
  addPlaceReader,
  savePlace,
  takePlace,
  type VideoPlace,
} from '@/components/islands/video-place'

const stops: Array<() => void> = []
afterEach(() => {
  cleanup()
  stops.splice(0).forEach((stop) => stop())
})

const place = (over: Partial<VideoPlace> = {}): VideoPlace => ({
  time: 0,
  playing: false,
  volume: 0.25,
  muted: false,
  rate: 1,
  ...over,
})

const read = (hls: string, value: VideoPlace | null) => stops.push(addPlaceReader(hls, () => value))

const openPost = () => renderHook(() => useMarkPostOpen())

const HLS = 'https://v.redd.it/x/HLSPlaylist.m3u8'

describe('video places', () => {
  it('reads every player as a post opens, and finds a video whatever its query says', () => {
    const value = vi.fn(() => place({ time: 10 }))
    stops.push(addPlaceReader(`${HLS}?a=1`, value))
    expect(value).not.toHaveBeenCalled()
    openPost()
    expect(takePlace(`${HLS}?a=2`)).toEqual(place({ time: 10 }))
  })

  it('says "playing" once', () => {
    read(HLS, place({ time: 10, playing: true }))
    openPost()
    expect(takePlace(HLS)?.playing).toBe(true)
    expect(takePlace(HLS)).toEqual(place({ time: 10 }))
  })

  it('prefers the copy that is playing, then the one with a spot', () => {
    read(HLS, place({ time: 40 }))
    read(HLS, place({ time: 5, playing: true }))
    read(HLS, place({ muted: true }))
    openPost()
    expect(takePlace(HLS)?.time).toBe(5)
  })

  it('prefers a spot over a copy that only changed its sound', () => {
    read(HLS, place({ muted: true }))
    read(HLS, place({ time: 40 }))
    openPost()
    expect(takePlace(HLS)?.time).toBe(40)
  })

  it('holds nothing for a player with nothing to hand over', () => {
    read(HLS, null)
    openPost()
    expect(takePlace(HLS)).toBeUndefined()
  })

  it('forgets an earlier post, unless no player is there to read', () => {
    savePlace(HLS, place({ time: 10 }))
    const first = openPost()
    expect(takePlace(HLS)?.time).toBe(10)
    first.unmount()
    read('https://v.redd.it/y/HLSPlaylist.m3u8', null)
    openPost()
    expect(takePlace(HLS)).toBeUndefined()
  })

  it('does not read again for a second post on top of the first', () => {
    const value = vi.fn(() => place())
    stops.push(addPlaceReader(HLS, value))
    openPost()
    openPost()
    expect(value).toHaveBeenCalledTimes(1)
  })
})
