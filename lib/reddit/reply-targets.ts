import 'server-only'

import { logger } from '@/lib/logger'

import { redditFetch } from './client'
import { parseListing } from './listing'
import { authorName } from './mappers/shared'
import { isCommentFullname } from './names'
import { EXTRA_RESERVE, secondsUntilAllowed } from './rate-limit'
import { requireReader } from './reader'
import { CommentThing } from './schemas/comment'

/**
 * Who each parent comment was written by, in one `/api/info` request for all of them. A listing
 * of someone's comments names only the parent's id, so this is how "replied to X" learns X.
 * A failed request, a missing parent, and a deleted account leave their id out of the map:
 * the row then reads "replied", and the list around it is never lost. It is an extra, so it
 * stops with the others when the request budget runs low.
 */
export async function getReplyTargets(parents: readonly string[]): Promise<Map<string, string>> {
  const ids = [...new Set(parents.filter(isCommentFullname))]
  const names = new Map<string, string>()
  if (ids.length === 0) return names

  const { accessToken } = await requireReader()
  if (secondsUntilAllowed(accessToken, Date.now(), EXTRA_RESERVE) > 0) return names
  try {
    const path = '/api/info'
    const json = await redditFetch(path, { token: accessToken, query: { id: ids.join(',') } })
    for (const { data } of parseListing(json, CommentThing, path).items) {
      const author = authorName(data.author)
      if (author && ids.includes(data.name)) names.set(data.name, author)
    }
  } catch (error) {
    logger.warn('[reddit:reply-targets] lookup failed', {
      error: error instanceof Error ? error.name : 'unknown',
    })
    return new Map()
  }
  return names
}
