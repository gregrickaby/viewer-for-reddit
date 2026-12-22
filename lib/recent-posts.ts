/*
 * The posts opened last, in one cookie: a tag for the reader, then post ids, newest first,
 * joined with dots. The browser writes it and Home reads it, so this module loads in both.
 */

import { THING_ID_BODY } from '@/lib/url-state'

export const RECENT_COOKIE = 'rv_recent'
export const RECENT_MAX = 10
/** As long as a sign-in lasts. */
export const RECENT_MAX_AGE = 60 * 60 * 24 * 30

/** Room for the tag and ten of the longest ids. */
const VALUE_LIMIT = 256

const ID = new RegExp(`^${THING_ID_BODY}$`)

/** The reader's post ids. A value that is anything but what `addRecent` writes for them gives none. */
export function parseRecent(value: string | undefined, reader: string): string[] {
  if (!value || value.length > VALUE_LIMIT) return []
  const [tag, ...ids] = value.split('.')
  if (tag !== reader || ids.length > RECENT_MAX || new Set(ids).size !== ids.length) return []
  return ids.every((id) => ID.test(id)) ? ids : []
}

/** The cookie's value with `id` first. Another reader's list is dropped. */
export function addRecent(value: string | undefined, reader: string, id: string): string {
  const rest = parseRecent(value, reader).filter((other) => other !== id)
  return [reader, id, ...rest].slice(0, RECENT_MAX + 1).join('.')
}
