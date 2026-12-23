'use client'

/*
 * Where each video stands, so the one a post shows carries on from the one in the feed, and back.
 * In memory only, keyed by the playlist address without its query, which Reddit signs afresh.
 */

import { isPostOpen, watchPostOpen } from './post-open'

export interface VideoPlace {
  time: number
  playing: boolean
  volume: number
  muted: boolean
  rate: number
}

/** Says where a feed player stands, or `null` when nobody has touched it. */
type Reader = () => VideoPlace | null

const places = new Map<string, VideoPlace>()
const readers = new Map<Reader, string>()
let wasOpen = isPostOpen()

function keyOf(hls: string) {
  return hls.split('?')[0]!
}

/** Of two copies of one video, the playing one wins, then the one with a spot. */
function rank({ playing, time }: VideoPlace) {
  return playing ? 2 : time > 0 ? 1 : 0
}

// Read as the post opens, before the feed's players pause under it.
watchPostOpen(() => {
  const opened = !wasOpen && isPostOpen()
  wasOpen = isPostOpen()
  // With no player to read, such as on a page shown again, the post's own places stay.
  if (!opened || readers.size === 0) return
  places.clear()
  for (const [read, key] of readers) {
    const place = read()
    const held = places.get(key)
    if (place && (!held || rank(place) > rank(held))) places.set(key, place)
  }
})

/** Adds a feed player to those read when a post opens. Returns the function that removes it. */
export function addPlaceReader(hls: string, read: Reader): () => void {
  readers.set(read, keyOf(hls))
  return () => {
    readers.delete(read)
  }
}

export function savePlace(hls: string, place: VideoPlace) {
  places.set(keyOf(hls), place)
}

/** The video's place. It says "playing" only the first time. */
export function takePlace(hls: string): VideoPlace | undefined {
  const place = places.get(keyOf(hls))
  if (!place) return
  places.set(keyOf(hls), { ...place, playing: false })
  return place
}
