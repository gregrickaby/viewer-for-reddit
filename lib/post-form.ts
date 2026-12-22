import type { ActionError } from '@/lib/actions/result'

/*
 * The create-post form's limits and state, shared by the Server Action and the form. Types and
 * constants only.
 */

/** Reddit's limits for a title and a text post's body. */
export const TITLE_MAX = 300
export const BODY_MAX = 40_000

/** Reddit's limits for a gallery. */
export const CAPTION_MAX = 180
export const GALLERY_MAX = 20
export const FLAIR_TEXT_MAX = 64

/** The largest files the upload route takes. The video limit fits under the proxy's 100 MB. */
export const IMAGE_MAX_BYTES = 20_000_000
export const VIDEO_MAX_BYTES = 95_000_000

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']
export const VIDEO_TYPES = ['video/mp4', 'video/quicktime']

/** Where a file is sent, on this site. */
export const UPLOAD_PATH = '/api/upload'

export type MediaKind = 'image' | 'video'

/** What a file of this type is, or null when it can't be posted. */
export function mediaKind(type: string): MediaKind | null {
  if (IMAGE_TYPES.includes(type)) return 'image'
  return VIDEO_TYPES.includes(type) ? 'video' : null
}

/** The tab the form was sent from. A form sent without script has none. */
export type PostKind = 'text' | 'link' | 'media'

export type PostField = 'sr' | 'title' | 'url' | 'text' | 'flair' | 'media'

/** One uploaded file: the upload route's sealed reference, and its gallery caption. */
interface MediaValue {
  asset: string
  caption: string
}

export interface PostValues {
  sr: string
  title: string
  url: string
  text: string
  nsfw: boolean
  spoiler: boolean
  kind?: PostKind
  flairId?: string
  flairText?: string
  media?: MediaValue[]
  /** The sealed reference of a video's poster picture. */
  poster?: string
}

/**
 * `href` is the new post, or the reader's own posts when Reddit is still processing the files and
 * hasn't said where the post is. A refusal names its field when it has one. The action's refusal also
 * sends back what was typed, for a form posted without script. */
export type PostFormState =
  | { ok: true; href: string; processing?: boolean }
  | { ok: false; error: ActionError; field: PostField | null; values?: PostValues }
  | null
