'use client'

import { useEffect } from 'react'

import { addRecent, RECENT_COOKIE, RECENT_MAX_AGE } from '@/lib/recent-posts'

/**
 * Remembers that this post was opened, for Home's sidebar. An effect, so a post that is only
 * prefetched or kept hidden writes nothing.
 */
export function RememberPost({ id, reader }: { id: string; reader: string }) {
  useEffect(() => {
    const prefix = `${RECENT_COOKIE}=`
    const stored = document.cookie
      .split('; ')
      .find((pair) => pair.startsWith(prefix))
      ?.slice(prefix.length)
    document.cookie = `${prefix}${addRecent(stored, reader, id)}; Path=/; Max-Age=${RECENT_MAX_AGE}; Secure; SameSite=Lax`
  }, [id, reader])
  return null
}
