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

/** A held place, and whether a post left it. */
interface HeldPlace extends VideoPlace {
  saved: boolean
}

/**
 * Says where a feed player stands as a post opens: its place, `null` when nobody has touched it,
 * or `undefined` when a post already covered it, so it has nothing new to say.
 */
type Reader = () => VideoPlace | null | undefined

const places = new Map<string, HeldPlace>()
const readers = new Map<Reader, string>()
/** Videos nobody has touched on the page this post opened over: they start at 0:00. */
const untouched = new Set<string>()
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
  if (!wasOpen) return
  // "Playing" is only for the post it was read for, and another may open over or in place of it.
  for (const place of places.values()) place.playing = false
  if (!opened) return
  const found = new Map<string, VideoPlace | null | undefined>()
  for (const [read, key] of readers) {
    const place = read()
    const held = found.get(key)
    if (place) {
      if (!held || rank(place) > rank(held)) found.set(key, place)
    } else if (!held && (place === undefined || !found.has(key))) {
      found.set(key, place)
    }
  }
  untouched.clear()
  // A video no player here shows keeps what is held.
  for (const [key, place] of found) {
    if (place) places.set(key, { ...place, saved: false })
    else if (place === null) untouched.add(key)
  }
})

/** Adds a feed player to those read when a post opens. Returns the function that removes it. */
export function addPlaceReader(hls: string, read: Reader): () => void {
  const key = keyOf(hls)
  readers.set(read, key)
  return () => {
    readers.delete(read)
    // A page being left holds where its video got to, for a post that opens before it is read.
    const place = read()
    if (!place) {
      // Untouched goes with the last page showing it that way.
      if (![...readers].some(([other, k]) => k === key && other() === null)) untouched.delete(key)
      return
    }
    untouched.delete(key)
    // A feed still waiting to take what a post left takes this newer place instead.
    places.set(key, { ...place, playing: false, saved: !!places.get(key)?.saved })
  }
}

/** Holds where a post's player left the video. */
export function savePlace(hls: string, place: VideoPlace) {
  untouched.delete(keyOf(hls))
  places.set(keyOf(hls), { ...place, saved: true })
}

/** The video's place. It says "playing" only the first time. */
export function takePlace(hls: string): HeldPlace | undefined {
  const place = places.get(keyOf(hls))
  if (!place || untouched.has(keyOf(hls))) return
  places.set(keyOf(hls), { ...place, playing: false })
  return place
}
