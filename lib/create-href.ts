/** Feeds that read like a community but take no posts of their own. */
const FEEDS = new Set(['popular', 'all'])

/** Where Create goes from a page: the community's own form inside one, else the picker's. */
export function createHref(pathname: string): string {
  const [, name = ''] = /^\/r\/([A-Za-z0-9_]{2,21})(?:\/|$)/.exec(pathname) ?? []
  return name && !FEEDS.has(name.toLowerCase()) ? `/r/${name}/submit` : '/submit'
}
