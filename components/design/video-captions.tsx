'use client'

import { createElement, useEffect, useRef, useState, type ReactNode } from 'react'

import styles from './video-captions.module.css'

/** The `<track>` states the browser reports: its file is loaded, or could not be. */
const TRACK_LOADED = 2
const TRACK_ERROR = 3

/** The only tags a cue keeps: the active word's underline, and bold and italic. */
const KEPT_TAGS = new Set(['b', 'i', 'u'])
/** Ruby annotations are read twice if their text is kept. */
const DROPPED_TAGS = new Set(['rp', 'rt'])

/**
 * The nodes of one cue as React nodes. `fragment` is what `getCueAsHTML()` gives: the browser
 * has already parsed the cue and decoded its entities. Only `<b>`, `<i>` and `<u>` stay; any
 * other tag gives up its element and keeps its text, and timestamps are dropped.
 */
export function cueNodes(fragment: ParentNode, path = ''): ReactNode[] {
  return [...fragment.childNodes].flatMap((node, index): ReactNode[] => {
    if (node.nodeType === Node.TEXT_NODE) return [node.textContent]
    if (node.nodeType !== Node.ELEMENT_NODE) return []
    const tag = (node as Element).tagName.toLowerCase()
    if (DROPPED_TAGS.has(tag)) return []
    // Keys come from the whole path, so nodes that a dropped tag lifted into this list stay unique.
    const key = `${path}${index}`
    const children = cueNodes(node as Element, `${key}.`)
    return KEPT_TAGS.has(tag) ? [createElement(tag, { key }, ...children)] : children
  })
}

/** The cue as the nodes to draw, from its HTML form, or its plain text where a browser lacks one. */
function nodesOf(cue: VTTCue): ReactNode[] {
  return typeof cue.getCueAsHTML === 'function' ? cueNodes(cue.getCueAsHTML()) : [cue.text]
}

/** Other tracks the browser or a stream library may turn on. Metadata tracks are not captions. */
const CAPTION_KINDS = new Set(['captions', 'subtitles'])

function setMode(track: TextTrack, mode: TextTrackMode) {
  track.mode = mode
}

/** A hidden track loads its file and fires `cuechange`, and the browser draws nothing. */
function hide(track: TextTrack) {
  setMode(track, 'hidden')
}

interface FullscreenVideo extends HTMLVideoElement {
  /** Safari's video-only fullscreen. */
  webkitDisplayingFullscreen?: boolean
}

interface TrackState {
  /** The file this state belongs to. A state for another file is stale and ignored. */
  url: string
  /** The `<track>` element that read it: a new element starts again, even for the same file. */
  element: HTMLTrackElement | null
  ready: boolean
  /** The cues showing now, in the order the track lists them. */
  lines: ReactNode[][]
}

/** What a player knows about its captions. */
export interface Captions {
  /** The file has cues, so there is something to turn on. */
  available: boolean
  /** The cues showing at the current time. */
  lines: ReactNode[][]
  /** Pass to the `<track>` element's `ref`. */
  trackRef: (element: HTMLTrackElement | null) => void
}

/**
 * Follows the `<track>` the player renders once it starts. The track stays hidden, so the
 * browser never draws its own box, and the player draws the active cues itself. A file that is
 * missing, unreadable or empty leaves `available` false.
 *
 * Other caption and subtitle tracks that something turns on are hidden again, and so is ours if
 * the browser shows it. Only in the video-only fullscreen of an older iPhone, where the page's
 * box can't draw, does ours show, while `on`. What a reader chooses in that system menu goes to
 * `onNativeChoice` when fullscreen ends.
 */
export function useCaptions(
  url: string | undefined,
  on: boolean,
  onNativeChoice: (on: boolean) => void,
): Captions {
  const [element, trackRef] = useState<HTMLTrackElement | null>(null)
  const [state, setState] = useState<TrackState>({
    element: null,
    lines: [],
    ready: false,
    url: '',
  })
  const latest = useRef({ on, onNativeChoice })
  useEffect(() => {
    latest.current = { on, onNativeChoice }
  })

  useEffect(() => {
    // Right after the file changes, `element` is still the old track, which belongs to the old file.
    if (!element || !url || element.getAttribute('src') !== url) return
    const track = element.track
    const video = element.closest<FullscreenVideo>('video')
    let live = true
    // The file can change while the video is in native fullscreen: carry on from there.
    let native = video?.webkitDisplayingFullscreen === true
    const update = () => {
      if (!live) return
      const active = track.activeCues ? [...track.activeCues] : []
      setState({
        element,
        lines: active.map((cue) => nodesOf(cue as VTTCue)),
        ready: (track.cues?.length ?? 0) > 0,
        url,
      })
    }
    const loaded = () => {
      if (!live) return
      if ((track.cues?.length ?? 0) > 0) update()
      else setState({ element, lines: [], ready: false, url })
    }
    const failed = () => {
      if (live) setState({ element, lines: [], ready: false, url })
    }
    // Only one box is drawn: ours, except in a fullscreen that shows the video alone.
    const enforce = () => {
      if (!video || native) return
      for (const other of video.textTracks) {
        const ours = other === track
        if (other.mode === 'showing' && (ours || CAPTION_KINDS.has(other.kind))) hide(other)
      }
    }
    const nativeBegin = () => {
      native = true
      if (latest.current.on) setMode(track, 'showing')
    }
    const nativeEnd = () => {
      native = false
      const chosen = track.mode === 'showing'
      hide(track)
      if (chosen !== latest.current.on) latest.current.onNativeChoice(chosen)
    }
    video?.addEventListener('webkitbeginfullscreen', nativeBegin)
    video?.addEventListener('webkitendfullscreen', nativeEnd)
    video?.textTracks.addEventListener('change', enforce)
    element.addEventListener('load', loaded)
    element.addEventListener('error', failed)
    track.addEventListener('cuechange', update)
    if (native && latest.current.on) setMode(track, 'showing')
    else hide(track)
    enforce()
    if (element.readyState === TRACK_LOADED) loaded()
    else if (element.readyState === TRACK_ERROR) failed()
    return () => {
      live = false
      element.removeEventListener('load', loaded)
      element.removeEventListener('error', failed)
      track.removeEventListener('cuechange', update)
      video?.removeEventListener('webkitbeginfullscreen', nativeBegin)
      video?.removeEventListener('webkitendfullscreen', nativeEnd)
      video?.textTracks.removeEventListener('change', enforce)
    }
  }, [element, url])

  const current = state.url === url && state.element === element
  return {
    available: current && state.ready,
    lines: current ? state.lines : [],
    trackRef,
  }
}

interface CaptionBoxProps {
  /** One entry per cue showing, each as the nodes to draw. Overlapping cues stack in order. */
  lines: ReactNode[][]
}

/**
 * The caption box, drawn over the picture above the controls' line. It sits at the same height
 * whether the controls are up or faded, and lets every press through to the picture. Nothing in
 * it is a live region: a screen reader does not read it word by word.
 *
 * @summary the captions over a video
 */
export function CaptionBox({ lines }: CaptionBoxProps) {
  if (lines.length === 0) return null
  return (
    <div className={styles.overlay} data-captions>
      {lines.map((nodes, index) => (
        <p className={styles.cue} key={index}>
          {nodes}
        </p>
      ))}
    </div>
  )
}
