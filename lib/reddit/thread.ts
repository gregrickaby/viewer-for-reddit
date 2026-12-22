import 'server-only'

import { requireAuth } from '@/lib/auth/session'
import type { CommentSort, ThreadQuery } from '@/lib/url-state'
import type { ThreadView } from '@/lib/view-models'

import { redditFetch } from './client'
import { RedditNotFoundError, RedditRateLimitError, RedditTimeoutError } from './errors'
import { parseItems, parseListing, parseResponse } from './listing'
import { mapComment, mapCommentTree, mapMore } from './mappers/comment'
import { mapPost } from './mappers/post'
import { resolveMore, type FlatNode } from './more'
import { isThingId } from './names'
import { CommentOrMore } from './schemas/comment'
import { LinkThing } from './schemas/link'
import { CommentsResponse, FormResponse } from './schemas/responses'

interface ThreadRequest {
  /** The post id, without `t3_`. */
  id: string
  query: ThreadQuery
  /** A comment id, for the single-thread view. */
  focusCommentId: string | null
}

/**
 * A post and its comments in one Reddit call, with any `more`
 * nodes listed in the URL expanded in place.
 */
export async function getThread({ id, query, focusCommentId }: ThreadRequest): Promise<ThreadView> {
  if (!isThingId(id)) throw new RedditNotFoundError()
  const focus = focusCommentId && isThingId(focusCommentId) ? focusCommentId : null
  const { accessToken, username } = await requireAuth()

  const path = `/comments/${id}`
  const json = await redditFetch(path, {
    token: accessToken,
    query: {
      // Left out, Reddit applies the thread's suggested sort.
      sort: query.sort ?? undefined,
      limit: 200,
      depth: 8,
      comment: focus,
      context: focus ? 3 : undefined,
      // The community's picture and color, for the post's header.
      sr_detail: 'true',
    },
  })
  const [postListing, commentListing] = parseResponse(json, CommentsResponse, path)
  const link = parseListing(postListing, LinkThing, path).items[0]
  if (!link) throw new RedditNotFoundError()

  const post = mapPost(link.data, username)
  const sort = query.sort ?? post.suggestedSort ?? 'confidence'
  const tree = mapCommentTree(commentListing, path, username)
  const comments =
    query.more.length > 0
      ? await resolveMore(tree, query.more, (children) =>
          fetchMoreChildren(accessToken, username, link.data.name, children, sort),
        )
      : tree

  return { post, sort, comments, focusCommentId: focus }
}

async function fetchMoreChildren(
  token: string,
  viewer: string,
  linkId: string,
  children: string[],
  sort: CommentSort,
): Promise<FlatNode[] | null> {
  const path = '/api/morechildren'
  let json: unknown
  try {
    json = await redditFetch(path, {
      token,
      query: {
        api_type: 'json',
        link_id: linkId,
        children: children.join(','),
        sort,
        limit_children: false,
      },
    })
  } catch (error) {
    // A busy or slow Reddit leaves the link to try again. Anything else fails, a rejected
    // session included, so the reader is signed out.
    if (error instanceof RedditRateLimitError || error instanceof RedditTimeoutError) return null
    throw error
  }
  const response = parseResponse(json, FormResponse, path).json
  // Reddit answers 200 with errors (a rate limit, say): keep the link, don't drop the replies.
  if (response.errors.length > 0) return null
  const things = response.data?.things ?? []
  return parseItems(things, CommentOrMore, path).map((thing) =>
    thing.kind === 'more'
      ? { parentId: thing.data.parent_id, node: mapMore(thing.data) }
      : {
          parentId: thing.data.parent_id,
          node: { kind: 'comment', comment: mapComment(thing.data, viewer), replies: [] },
        },
  )
}

interface RawComment {
  id?: unknown
  author?: unknown
  body?: unknown
  edited?: unknown
}

/** Finds the comment with `id` anywhere in a raw comments response. */
function findComment(node: unknown, id: string): RawComment | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findComment(child, id)
      if (found) return found
    }
  } else if (node && typeof node === 'object') {
    const record = node as Record<string, unknown>
    if (record.id === id && 'body' in record) return record
    for (const child of Object.values(record)) {
      const found = findComment(child, id)
      if (found) return found
    }
  }
  return null
}

/** Markdown as compared: line ends and outer spaces are not an edit. */
function sameText(body: unknown, text: string): boolean {
  const plain = (value: string) => value.replace(/\r\n?/g, '\n').trim()
  return typeof body === 'string' && plain(body) === plain(text)
}

/**
 * Waits until Reddit's comment listing reflects a write to one comment: it
 * appears (`'present'`), reads `{ body }` after an edit, or is marked deleted (`'deleted'`). Reddit serves the
 * thread from a cache that can lag the write by a second or two, so
 * re-rendering straight away would show the old tree. Gives up quietly.
 */
export async function waitForComment(
  postId: string,
  commentId: string,
  until: 'present' | 'deleted' | { body: string } = 'present',
): Promise<void> {
  if (!isThingId(postId)) return
  const { accessToken } = await requireAuth()
  // When the first read saw the comment last edited.
  let editedAt: unknown
  for (let attempt = 0; attempt < 5; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 400 * attempt))
    try {
      const json = await redditFetch(`/comments/${postId}`, {
        token: accessToken,
        // The comment's own branch: a whole listing leaves out old and deep replies.
        query: { sort: 'new', limit: 500, comment: commentId },
      })
      const found = findComment(json, commentId)
      const done =
        until === 'present'
          ? found
          : until === 'deleted'
            ? !found || found.author === '[deleted]'
            : sameText(found?.body, until.body) ||
              // Reddit may store the text a little differently: a new edited time is it too.
              (editedAt !== undefined && found?.edited !== editedAt)
      editedAt ??= found?.edited
      if (done) return
    } catch {
      return
    }
  }
}
