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

/** A held place, and when it was written: a later one has a higher stamp. */
interface HeldPlace extends VideoPlace {
  stamp: number
}

/**
 * Says where a feed player stands as a post opens: its place, `null` when nobody has touched it,
 * or `undefined` when a post already covered it and there is nothing new to say. `opening` says a
 * post is opening over its page.
 */
type Reader = (opening?: boolean) => VideoPlace | null | undefined

const places = new Map<string, HeldPlace>()
const readers = new Map<Reader, string>()
/** Videos nobody has touched on the page this post opened over, or shown again under a post: they start at 0:00. */
const untouched = new Set<string>()
let wasOpen = isPostOpen()
let stamp = 0

/** The stamp of the latest write. */
export function placeStamp() {
  return stamp
}

/** The stamp of the place held for `hls`, or 0 where none is held. */
export function heldStamp(hls: string) {
  return places.get(keyOf(hls))?.stamp ?? 0
}

/** Whether a post's player would start `hls` at 0:00, its page showing it untouched. */
export function startsUntouched(hls: string) {
  return untouched.has(keyOf(hls))
}

function hold(key: string, place: VideoPlace) {
  places.set(key, { ...place, stamp: ++stamp })
}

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
    const place = read(true)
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
    if (place) hold(key, place)
    else if (place === null) untouched.add(key)
  }
})

/**
 * Adds a feed player to those read when a post opens. Returns the function that removes it.
 * `covered` says a post has covered its page before, so the page is now shown again.
 */
export function addPlaceReader(hls: string, read: Reader, covered = false): () => void {
  const key = keyOf(hls)
  readers.set(read, key)
  // A page shown again under a post was not asked as the post opened.
  if (covered && isPostOpen()) {
    // Whichever copy is added first, one with a newer spot to keep has the last word.
    if ([...readers].every(([other, at]) => at !== key || other() === null)) untouched.add(key)
    else untouched.delete(key)
  }
  return () => {
    readers.delete(read)
    // A page being left holds where its video got to, for a post that opens before it is read.
    const place = read()
    if (!place) return
    untouched.delete(key)
    hold(key, { ...place, playing: false })
  }
}

/** Holds where a post's player left the video. */
export function savePlace(hls: string, place: VideoPlace) {
  untouched.delete(keyOf(hls))
  hold(keyOf(hls), place)
}

/**
 * The video's place, which says "playing" only the first time. A post's player gets none where the
 * page it opened over shows the video untouched. A feed player, covered at `since`, gets only one
 * written after that: the earlier one is its own, or older than what it shows.
 */
export function takePlace(hls: string, since?: number): HeldPlace | undefined {
  const key = keyOf(hls)
  const place = places.get(key)
  if (!place || (since === undefined ? untouched.has(key) : place.stamp <= since)) return
  places.set(key, { ...place, playing: false })
  return place
}
