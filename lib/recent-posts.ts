/*
 * The posts opened last, in one cookie: a tag for the reader, then one entry for each post,
 * newest first, joined with dots. An entry is the post's id, with its community's id after a
 * hyphen when known. The browser writes it and Home reads it, so this module loads in both.
 */

import { THING_ID_BODY } from '@/lib/url-state'

export const RECENT_COOKIE = 'rv_recent'
export const RECENT_MAX = 10
/** As long as a sign-in lasts. */
export const RECENT_MAX_AGE = 60 * 60 * 24 * 30

/** Room for the tag and ten of the longest entries. */
const VALUE_LIMIT = 512

const ID = new RegExp(`^${THING_ID_BODY}$`)
const ENTRY = new RegExp(`^${THING_ID_BODY}(-${THING_ID_BODY})?$`)

/** One remembered post. Both ids are without their `t3_` and `t5_` prefixes. */
interface RecentEntry {
  id: string
  community?: string
}

function entryOf(text: string): RecentEntry {
  const [id = '', community] = text.split('-')
  return community ? { id, community } : { id }
}

/** The reader's posts. A value that is anything but what `addRecent` writes for them gives none. */
export function parseEntries(value: string | undefined, reader: string): RecentEntry[] {
  if (!value || value.length > VALUE_LIMIT) return []
  const [tag, ...texts] = value.split('.')
  if (tag !== reader || texts.length > RECENT_MAX) return []
  if (!texts.every((text) => ENTRY.test(text))) return []
  const entries = texts.map(entryOf)
  return new Set(entries.map(({ id }) => id)).size === entries.length ? entries : []
}

/** The reader's post ids, newest first. */
export function parseRecent(value: string | undefined, reader: string): string[] {
  return parseEntries(value, reader).map(({ id }) => id)
}

/** The cookie's value with this post first. Another reader's list is dropped. */
export function addRecent(
  value: string | undefined,
  reader: string,
  id: string,
  community?: string,
): string {
  const first = community && ID.test(community) ? `${id}-${community}` : id
  const rest = parseEntries(value, reader)
    .filter((entry) => entry.id !== id)
    .map((entry) => (entry.community ? `${entry.id}-${entry.community}` : entry.id))
  return [reader, first, ...rest].slice(0, RECENT_MAX + 1).join('.')
}

/** The cookie's value out of `document.cookie`. */
export function recentCookie(cookies: string): string | undefined {
  const prefix = `${RECENT_COOKIE}=`
  return cookies
    .split('; ')
    .find((pair) => pair.startsWith(prefix))
    ?.slice(prefix.length)
}

/** The post ids a value holds, joined, to tell whether the list has changed. */
export function rememberedIds(value: string | undefined): string {
  const [, ...texts] = value?.split('.') ?? []
  return texts.map((text) => entryOf(text).id).join('.')
}
