import type { ActionError } from '@/lib/actions/result'

/*
 * The create-post form's limits and state, shared by the Server Action and the form. Types and
 * constants only.
 */

/** Reddit's limits for a title and a text post's body. */
export const TITLE_MAX = 300
export const BODY_MAX = 40_000

export type PostField = 'sr' | 'title' | 'url' | 'text'

export interface PostValues {
  sr: string
  title: string
  url: string
  text: string
  nsfw: boolean
  spoiler: boolean
}

/** `href` is the new post. A refusal keeps what was typed, and names its field when it has one. */
export type PostFormState =
  | { ok: true; href: string }
  | { ok: false; error: ActionError; field: PostField | null; values: PostValues }
  | null
