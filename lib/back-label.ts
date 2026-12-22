import { communityName } from './format'

/** Pages with a fixed name, by path. */
const PAGES: Record<string, string> = {
  '/home': 'Home',
  '/saved': 'Saved',
  '/search': 'Search',
  '/active': 'Active threads',
  '/subreddits': 'Subscriptions',
  '/multis': 'Custom feeds',
  '/settings': 'Settings',
}

function decode(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

function segments(pathname: string): string[] {
  return pathname.replace(/\/+$/, '').split('/').slice(1).map(decode)
}

/** The id of the post at `pathname`, under any slug or focused comment, or null for any other page. */
export function postIdOf(pathname: string): string | null {
  const [first, , third, fourth] = segments(pathname)
  return first === 'r' && third === 'comments' && fourth ? fourth : null
}

/** Whether `pathname` is the post `postId`, under any slug, sort, or focused comment. */
export function isPostPath(pathname: string, postId: string): boolean {
  const [first, , third, fourth] = segments(pathname)
  return first === 'r' && third === 'comments' && fourth === postId
}

/** A tab history entry, as the Navigation API lists it. */
interface HistoryEntry {
  url: string | null
  sameDocument: boolean
}

/**
 * How many entries back from `current` the page before post `postId` is, skipping
 * entries the post added itself (a comment sort, the `#comments` jump, more replies).
 * Null when that page isn't in this document on `origin`: going back to it would
 * reload it instead of keeping its state and scroll.
 */
export function stepsBeforePost(
  entries: readonly HistoryEntry[],
  current: number,
  postId: string,
  origin: string,
): number | null {
  for (let index = current - 1; index >= 0; index--) {
    const entry = entries[index]
    if (!entry?.url || !entry.sameDocument) return null
    const url = new URL(entry.url)
    if (url.origin !== origin) return null
    if (!isPostPath(url.pathname, postId)) return current - index
  }
  return null
}

/**
 * The name a back link gives the app page at `pathname`, or null when it isn't
 * a page of the signed-in app.
 */
export function backLabel(pathname: string): string | null {
  const page = PAGES[pathname.replace(/\/+$/, '')]
  if (page) return page

  const parts = segments(pathname)
  const [first, name, third, fourth, fifth] = parts
  if (!name) return null
  if (first === 'r' && parts.length === 2) return communityName(name!)
  if (first === 'r' && third === 'comments') return 'Post'
  if (first === 'r' && third === 'search' && parts.length === 3) return 'Search'
  if ((first === 'm' || first === 'multis') && parts.length === 2) return `m/${name}`
  if (first === 'user' && parts.length === 2) return `u/${name}`
  if (first === 'user' && third === 'm' && fourth && !fifth) return `m/${fourth}`
  if (first === 'live' && parts.length === 2) return 'Live thread'
  return null
}
