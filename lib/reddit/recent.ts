import 'server-only'

import { createHmac } from 'node:crypto'
import { cookies } from 'next/headers'
import { cache } from 'react'

import { getUsername, requireAuth } from '@/lib/auth/session'
import { env } from '@/lib/env'
import { parseRecent, RECENT_COOKIE } from '@/lib/recent-posts'
import type { PostView } from '@/lib/view-models'

import { redditFetch } from './client'
import { parseListing } from './listing'
import { mapPost } from './mappers/post'
import { isThingId } from './names'
import { LinkThing } from './schemas/link'

/**
 * What ties the recent posts cookie to one account without naming it. It is keyed with the
 * session secret, so a name can't be checked against it from outside.
 */
export function readerTag(username: string): string {
  return createHmac('sha256', env.SESSION_SECRET)
    .update(`recent-posts:${username.toLowerCase()}`)
    .digest('base64url')
    .slice(0, 22)
}

/** The signed-in reader's remembered post ids, newest first. Calls nothing on Reddit. */
export async function getRecentIds(): Promise<string[]> {
  const [jar, username] = await Promise.all([cookies(), getUsername()])
  if (!username) return []
  const ids = parseRecent(jar.get(RECENT_COOKIE)?.value, readerTag(username))
  return ids.every(isThingId) ? ids : []
}

/**
 * The remembered posts Reddit still shows, in one call, or in none when nothing is remembered.
 * Kept for one request only, so it is never shared between readers and follows the cookie.
 */
export const getRecentPosts = cache(async (): Promise<PostView[]> => {
  const ids = await getRecentIds()
  if (ids.length === 0) return []
  const { accessToken } = await requireAuth()
  const path = '/api/info'
  const json = await redditFetch(path, {
    token: accessToken,
    query: { id: ids.map((id) => `t3_${id}`).join(','), sr_detail: 'true' },
  })
  const posts = new Map(
    parseListing(json, LinkThing, path).items.map((item) => [item.data.id, mapPost(item.data)]),
  )
  return ids.flatMap((id) => {
    const post = posts.get(id)
    return post && !post.removal ? [post] : []
  })
})
