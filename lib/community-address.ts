import { isPseudoSubreddit } from '@/lib/feed/feed-source'
import { joinedSubreddits } from '@/lib/reddit/names'

import { communityName } from './format'

/** The address as written: `pics%2Baww` reads as `pics+aww`. */
export function addressName(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

/** Whether an address names several communities joined with `+`. */
export function isJoinedAddress(address: string): boolean {
  return address.includes('+')
}

/**
 * The tab title of `/r/<address>`: `r/pics`, `r/pics + aww` for several communities, or
 * `Communities` for a joined address that isn't valid.
 */
export function communityTitle(address: string): string {
  if (!isJoinedAddress(address)) {
    return communityName(isPseudoSubreddit(address) ? address.toLowerCase() : address)
  }
  const names = joinedSubreddits(address)
  return names ? names.map((name) => `r/${name}`).join(' + ') : 'Communities'
}
