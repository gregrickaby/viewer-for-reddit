import 'server-only'

import { createHmac } from 'node:crypto'
import { cookies } from 'next/headers'
import { cache } from 'react'
import * as z from 'zod'

import { getUsername } from '@/lib/auth/session'
import { env } from '@/lib/env'
import { parseEntries, RECENT_COOKIE } from '@/lib/recent-posts'
import type { PostView } from '@/lib/view-models'

import { redditFetch } from './client'
import { parseListing } from './listing'
import { mapPost } from './mappers/post'
import { isThingId } from './names'
import { EXTRA_RESERVE, secondsUntilAllowed } from './rate-limit'
import { requireReader } from './reader'
import { LinkThing } from './schemas/link'
import { SubredditThing, type RedditSubreddit } from './schemas/subreddit'

const InfoThing = z.discriminatedUnion('kind', [LinkThing, SubredditThing])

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

/** The signed-in reader's remembered posts, newest first. Calls nothing on Reddit. */
async function getRecentEntries() {
  const [jar, username] = await Promise.all([cookies(), getUsername()])
  if (!username) return []
  const entries = parseEntries(jar.get(RECENT_COOKIE)?.value, readerTag(username))
  const valid = entries.every(
    ({ id, community }) => isThingId(id) && (community === undefined || isThingId(community)),
  )
  return valid ? entries : []
}

/** The ids of `getRecentEntries`' posts. */
export async function getRecentIds(): Promise<string[]> {
  return (await getRecentEntries()).map(({ id }) => id)
}

/**
 * The remembered posts Reddit still shows, in one call, or in none when nothing is remembered.
 * The same call asks for their communities, since `/api/info` adds no `sr_detail` to a post.
 * Kept for one request only, so it is never shared between readers and follows the cookie.
 */
export const getRecentPosts = cache(async (): Promise<PostView[]> => {
  const entries = await getRecentEntries()
  if (entries.length === 0) return []
  const auth = await requireReader()
  if (secondsUntilAllowed(auth.accessToken, Date.now(), EXTRA_RESERVE) > 0) return []
  const { accessToken } = auth
  const path = '/api/info'
  const communityIds = new Set(entries.flatMap(({ community }) => community ?? []))
  const json = await redditFetch(path, {
    token: accessToken,
    query: {
      id: [
        ...entries.map(({ id }) => `t3_${id}`),
        ...[...communityIds].map((id) => `t5_${id}`),
      ].join(','),
    },
  })
  const { items } = parseListing(json, InfoThing, path)
  const communities = new Map<string, RedditSubreddit>(
    items.flatMap((item) => (item.kind === 't5' ? [[`t5_${item.data.id}`, item.data]] : [])),
  )
  const posts = new Map(
    items.flatMap((item) => {
      if (item.kind !== 't3') return []
      const detail = communities.get(item.data.subreddit_id ?? '')
      return [[item.data.id, mapPost({ ...item.data, sr_detail: detail })] as const]
    }),
  )
  return entries.flatMap(({ id }) => {
    const post = posts.get(id)
    return post && !post.removal ? [post] : []
  })
})
