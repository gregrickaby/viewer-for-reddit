/** Pages with a fixed name, by path. */
const PAGES: Record<string, string> = {
  '/home': 'Home',
  '/saved': 'Saved',
  '/search': 'Search',
  '/active': 'Active threads',
  '/subreddits': 'Subscriptions',
  '/multis': 'Multireddits',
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

/** Whether `pathname` is the post `postId`, under any slug, sort, or focused comment. */
export function isPostPath(pathname: string, postId: string): boolean {
  const [first, , third, fourth] = segments(pathname)
  return first === 'r' && third === 'comments' && fourth === postId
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
  if (first === 'r' && parts.length === 2) return `r/${name}`
  if (first === 'r' && third === 'comments') return 'Post'
  if ((first === 'm' || first === 'multis') && parts.length === 2) return `m/${name}`
  if (first === 'user' && parts.length === 2) return `u/${name}`
  if (first === 'user' && third === 'm' && fourth && !fifth) return `m/${fourth}`
  if (first === 'live' && parts.length === 2) return 'Live thread'
  return null
}
