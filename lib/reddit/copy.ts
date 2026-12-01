import 'server-only'

import * as z from 'zod'

import { requireAuth } from '@/lib/auth/session'
import { commentMarkdown, postMarkdown } from '@/lib/markdown-copy'

import { redditFetch } from './client'
import { RedditNotFoundError } from './errors'
import { parseListing } from './listing'
import { commentRemoval } from './mappers/comment'
import { removalFrom } from './mappers/shared'
import { CommentThing } from './schemas/comment'
import { LinkThing } from './schemas/link'

const Thing = z.discriminatedUnion('kind', [LinkThing, CommentThing])

/**
 * A post or comment as markdown, in one `/api/info` request. A comment's post
 * is the one its own `link_id` names, so a mismatched `post` from the client
 * can't pair it with the wrong title. A removed or deleted item throws
 * `RedditNotFoundError`: its `[removed]` text is never returned.
 */
export async function getThingMarkdown(id: string, post: string | null): Promise<string> {
  const { accessToken } = await requireAuth()
  const path = '/api/info'
  const json = await redditFetch(path, {
    token: accessToken,
    query: { id: post ? `${id},${post}` : id },
  })
  const things = parseListing(json, Thing, path).items

  const target = things.find((thing) => thing.data.name === id)
  if (!target) throw new RedditNotFoundError()

  if (target.kind === 't3') {
    if (removalFrom(target.data.removed_by_category)) throw new RedditNotFoundError()
    return postMarkdown(target.data)
  }

  const parent = things.find(
    (thing) => thing.kind === 't3' && thing.data.name === target.data.link_id,
  )
  if (parent?.kind !== 't3' || commentRemoval(target.data)) throw new RedditNotFoundError()
  return commentMarkdown(target.data, parent.data)
}
