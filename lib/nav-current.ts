/** A link's path, lowercased and without its query, fragment or trailing slash. */
function normalize(value: string) {
  const path = value.split(/[?#]/)[0]!.toLowerCase().replace(/\/+$/, '')
  return path === '' ? '/' : path
}

/**
 * The one link that is the page being shown: the one at the address itself, or else the deepest
 * one the address sits under (a post under its community). Reddit names are case-insensitive, so
 * `/r/Pics` is `/r/pics`. Links that leave the site never match. Returns `null` when the address
 * is unknown or no link matches.
 */
export function currentHref(
  pathname: string | null | undefined,
  hrefs: readonly string[],
): string | null {
  if (!pathname) return null
  const here = normalize(pathname)
  let best: string | null = null
  let bestLength = -1
  for (const href of hrefs) {
    if (!href.startsWith('/')) continue
    const path = normalize(href)
    const within = here === path || (path !== '/' && here.startsWith(`${path}/`))
    if (within && path.length > bestLength) {
      best = href
      bestLength = path.length
    }
  }
  return best
}
