import type { ActionResult } from '@/lib/actions/result'
import {
  GALLERY_MAX,
  IMAGE_MAX_BYTES,
  mediaKind,
  UPLOAD_PATH,
  VIDEO_MAX_BYTES,
  type MediaKind,
  type PostKind,
} from '@/lib/post-form'

import { takeFrame } from './video-poster'

/*
 * The files of a new post as they upload, kept outside React so they outlast a move to another
 * community's form. The file goes to this site's upload route, never to Reddit from the browser.
 */

/** Files sent at once. The route takes three. */
const AT_ONCE = 2

export interface UploadItem {
  id: string
  file: File
  name: string
  kind: MediaKind
  status: 'uploading' | 'done' | 'error'
  /** From 0 to 100. */
  progress: number
  caption: string
  asset?: string
  error?: string
}

export interface Poster {
  /** `needed` asks the reader for a picture, because no frame could be taken. */
  status: 'making' | 'uploading' | 'done' | 'needed' | 'error'
  file?: Blob
  asset?: string
  error?: string
}

export interface UploadsState {
  items: UploadItem[]
  poster: Poster | null
  /** Why files that were just offered weren't taken. */
  rejected: string[]
  /** The last change, for a screen reader. */
  announcement: string
}

export interface Allowed {
  images: boolean
  videos: boolean
  galleries: boolean
}

type Send = (
  file: Blob,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
) => Promise<string>

/** Sends one file to the upload route and answers with its sealed reference. */
export function sendFile(
  file: Blob,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
): Promise<string> {
  return new Promise((resolve, reject) => {
    // `fetch` can't report how much of a body has been sent.
    const request = new XMLHttpRequest()
    const abort = () => request.abort()
    request.open('POST', UPLOAD_PATH)
    request.setRequestHeader('Content-Type', file.type)
    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
    })
    request.addEventListener('load', () => {
      let body: { ok?: boolean; data?: { asset?: string }; error?: { message?: string } } = {}
      try {
        body = JSON.parse(request.responseText) as typeof body
      } catch {
        // A proxy's error page, which is not JSON.
      }
      if (body.ok && body.data?.asset) resolve(body.data.asset)
      else reject(new Error(body.error?.message ?? "The upload didn't go through. Try again."))
    })
    const unreachable = () => reject(new Error("Couldn't reach the server. Try again."))
    request.addEventListener('error', unreachable)
    request.addEventListener('abort', unreachable)
    signal.addEventListener('abort', abort, { once: true })
    if (signal.aborted) return reject(new Error('Cancelled'))
    request.send(file)
  })
}

const EMPTY: UploadsState = { items: [], poster: null, rejected: [], announcement: '' }

export interface Uploads {
  get(): UploadsState
  subscribe(listener: () => void): () => void
  add(files: File[], allowed: Allowed): void
  remove(id: string): void
  /** Moves a gallery picture one place, `-1` earlier or `1` later. */
  move(id: string, by: -1 | 1): void
  caption(id: string, caption: string): void
  retry(id: string): void
  /** The reader's own picture for a video. */
  setPoster(file: File): void
  /** Removes the files with these ids, or all of them. */
  clear(ids?: string[]): void
  /** Whether every file of `other` has been here, even one removed since. */
  has(other: Uploads): boolean
  /** Adds the files of `other` that aren't here. If one breaks a limit, none are added. */
  merge(other: Uploads, allowed: Allowed): void
  /** The form's tab, which travels with the files to another community. */
  tab(): PostKind | undefined
  setTab(tab: PostKind): void
}

/** Shared, so files from two forms never share an id. */
let count = 0

/** The same file chosen twice has the same one. */
function print({ name, size, lastModified, type }: File): string {
  return JSON.stringify([name, size, lastModified, type])
}

export function createUploads({
  prepare,
  send = sendFile,
  frame = takeFrame,
}: {
  /** Run before each file, so the session is fresh. */
  prepare: () => Promise<ActionResult>
  send?: Send
  frame?: (file: Blob) => Promise<Blob>
}): Uploads {
  let state = EMPTY
  let running = 0
  let picked: PostKind | undefined
  const listeners = new Set<() => void>()
  const waiting: (() => Promise<void>)[] = []
  const controllers = new Map<string, AbortController>()
  const seen = new Set<string>()

  function set(change: Partial<UploadsState>) {
    state = { ...state, ...change }
    for (const listener of listeners) listener()
  }

  function update(id: string, change: Partial<UploadItem>) {
    set({ items: state.items.map((item) => (item.id === id ? { ...item, ...change } : item)) })
  }

  function next() {
    while (running < AT_ONCE && waiting.length) {
      running += 1
      void waiting.shift()!().finally(() => {
        running -= 1
        next()
      })
    }
  }

  async function transfer(file: Blob, key: string, onProgress: (percent: number) => void) {
    const controller = new AbortController()
    controllers.set(key, controller)
    // A dropped connection or a proxy's 5xx rejects with words meant for no reader.
    const ready = await prepare().catch(() => {
      throw new Error("Couldn't reach the server. Try again.")
    })
    if (!ready.ok) throw new Error(ready.error.message)
    if (controller.signal.aborted) throw new Error('Cancelled')
    return send(file, onProgress, controller.signal)
  }

  const words = (error: unknown) =>
    error instanceof Error ? error.message : "The upload didn't go through. Try again."

  function upload(id: string) {
    waiting.push(async () => {
      const item = state.items.find((candidate) => candidate.id === id)
      if (!item) return
      try {
        const asset = await transfer(item.file, id, (progress) => update(id, { progress }))
        update(id, { status: 'done', progress: 100, asset })
        set({ announcement: `${item.name} uploaded.` })
      } catch (error) {
        // A removed file's failure is nobody's news.
        if (!state.items.some((candidate) => candidate.id === id)) return
        update(id, { status: 'error', error: words(error) })
        set({ announcement: `${item.name} didn't upload. ${words(error)}` })
      }
    })
    next()
  }

  /** A newer poster, or the video's removal, leaves an older one's work unused. */
  let posterTurn = 0

  async function uploadPoster(source: () => Promise<Blob>, own: boolean) {
    const turn = (posterTurn += 1)
    const current = () => turn === posterTurn
    controllers.get('poster')?.abort()
    set({ poster: { status: 'making' } })
    let file: Blob
    try {
      file = await source()
    } catch {
      if (current()) {
        set({
          poster: { status: 'needed' },
          announcement: "Couldn't take a poster from the video. Add a poster picture.",
        })
      }
      return
    }
    if (!current()) return
    set({ poster: { status: 'uploading', file } })
    try {
      const asset = await transfer(file, 'poster', () => {})
      if (current()) set({ poster: { status: 'done', file, asset } })
    } catch (error) {
      if (current()) {
        set({
          poster: { status: own ? 'error' : 'needed', file, error: words(error) },
          announcement: `The poster didn't upload. ${words(error)}`,
        })
      }
    }
  }

  /** Why this file can't join those already taken, or null. */
  function refusal(file: File, taken: UploadItem[], allowed: Allowed): string | null {
    const kind = mediaKind(file.type)
    if (!kind) return `${file.name}: use a PNG, JPEG, GIF, WebP, MP4 or MOV file.`
    if (kind === 'image' && !allowed.images) return `${file.name}: images aren't allowed here.`
    if (kind === 'video' && !allowed.videos) return `${file.name}: videos aren't allowed here.`
    const limit = kind === 'image' ? IMAGE_MAX_BYTES : VIDEO_MAX_BYTES
    if (file.size > limit) return `${file.name} is over ${limit / 1_000_000} MB.`
    if (file.size === 0) return `${file.name} is empty.`
    if (taken.some((item) => item.kind === 'video') || (kind === 'video' && taken.length)) {
      return `${file.name}: a post takes one video, or images.`
    }
    if (kind === 'image' && !allowed.galleries && taken.length) {
      return `${file.name}: only one image is allowed here.`
    }
    if (taken.length >= GALLERY_MAX) {
      return `${file.name}: a gallery takes up to ${GALLERY_MAX} images.`
    }
    return null
  }

  return {
    get: () => state,
    tab: () => picked,
    setTab(tab) {
      picked = tab
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    add(files, allowed) {
      const added: UploadItem[] = []
      const rejected: string[] = []
      for (const file of files) {
        const reason = refusal(file, [...state.items, ...added], allowed)
        if (reason) {
          rejected.push(reason)
          continue
        }
        count += 1
        added.push({
          id: `file-${count}`,
          file,
          name: file.name,
          kind: mediaKind(file.type)!,
          status: 'uploading',
          progress: 0,
          caption: '',
        })
      }
      const announcement = [
        added.length === 1 ? `${added[0]!.name} added.` : '',
        added.length > 1 ? `${added.length} files added.` : '',
        ...rejected,
      ]
        .filter(Boolean)
        .join(' ')
      set({ items: [...state.items, ...added], rejected, announcement })
      for (const item of added) {
        seen.add(print(item.file))
        upload(item.id)
        if (item.kind === 'video') void uploadPoster(() => frame(item.file), false)
      }
    },
    remove(id) {
      const item = state.items.find((candidate) => candidate.id === id)
      if (!item) return
      set({
        items: state.items.filter((candidate) => candidate.id !== id),
        rejected: [],
        announcement: `${item.name} removed.`,
      })
      controllers.get(id)?.abort()
      if (item.kind === 'video') {
        posterTurn += 1
        controllers.get('poster')?.abort()
        set({ poster: null })
      }
    },
    move(id, by) {
      const from = state.items.findIndex((item) => item.id === id)
      const to = from + by
      if (from < 0 || to < 0 || to >= state.items.length) return
      const items = [...state.items]
      const [item] = items.splice(from, 1)
      items.splice(to, 0, item!)
      set({ items, announcement: `${item!.name} moved to ${to + 1} of ${items.length}.` })
    },
    caption: (id, caption) => update(id, { caption }),
    retry(id) {
      update(id, { status: 'uploading', progress: 0, error: undefined })
      upload(id)
    },
    setPoster(file) {
      if (mediaKind(file.type) !== 'image' || file.size > IMAGE_MAX_BYTES) {
        set({ rejected: [`${file.name}: the poster must be an image up to 20 MB.`] })
        return
      }
      set({ rejected: [] })
      void uploadPoster(() => Promise.resolve(file), true)
    },
    clear(ids) {
      const left = ids ? state.items.filter((item) => !ids.includes(item.id)) : []
      // Files added since stay, and so does their work.
      if (left.length) return set({ items: left, rejected: [] })
      posterTurn += 1
      waiting.length = 0
      for (const controller of controllers.values()) controller.abort()
      set(EMPTY)
    },
    has: (other) => other.get().items.every((item) => seen.has(print(item.file))),
    merge(other, allowed) {
      const here = new Set(state.items.map((item) => print(item.file)))
      const added: UploadItem[] = []
      const rejected: string[] = []
      for (const item of other.get().items) {
        if (here.has(print(item.file))) continue
        const reason = refusal(item.file, [...state.items, ...added], allowed)
        if (reason) rejected.push(reason)
        else added.push(item.status === 'uploading' ? { ...item, progress: 0 } : item)
      }
      if (rejected.length) return set({ rejected, announcement: rejected.join(' ') })
      set({ items: [...state.items, ...added], rejected })
      for (const item of added) {
        seen.add(print(item.file))
        // Its progress is reported to the other set, so this one sends it for itself.
        if (item.status === 'uploading') upload(item.id)
      }
    },
  }
}
