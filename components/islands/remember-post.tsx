'use client'

import { useEffect } from 'react'

import { addRecent, recentCookie, RECENT_COOKIE, RECENT_MAX_AGE } from '@/lib/recent-posts'

/**
 * Remembers that this post was opened, for Home's sidebar. An effect, so a post that is only
 * prefetched or kept hidden writes nothing.
 */
export function RememberPost({
  community,
  id,
  reader,
}: {
  community?: string
  id: string
  reader: string
}) {
  useEffect(() => {
    const value = addRecent(recentCookie(document.cookie), reader, id, community)
    document.cookie = `${RECENT_COOKIE}=${value}; Path=/; Max-Age=${RECENT_MAX_AGE}; Secure; SameSite=Lax`
  }, [community, id, reader])
  return null
}
