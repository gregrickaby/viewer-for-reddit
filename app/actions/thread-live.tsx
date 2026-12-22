'use server'

import { ViewTransition, type ReactNode } from 'react'
import * as z from 'zod'

import { AuthorAvatar } from '@/components/thread/author-avatar'
import { ThreadComment } from '@/components/thread/comment-tree'
import { bodyReveal, PostBodyText } from '@/components/thread/post-body'
import { drawPendingMedia, type PendingMediaResult } from '@/components/thread/post-media'
import type { ActionResult } from '@/lib/actions/result'
import { invalid, runAction } from '@/lib/actions/run-action'
import { loadAvatars } from '@/lib/reddit/avatars'
import { THING_ID_PATTERN } from '@/lib/reddit/names'
import { pollThread, readPost } from '@/lib/reddit/thread-live'
import { getSettings } from '@/lib/settings'

const Request = z.object({
  id: z.string().regex(THING_ID_PATTERN),
  cursor: z.object({
    since: z.number().int().min(0),
    // The ids sharing the newest second: a handful, never a page.
    seen: z.array(z.string().regex(THING_ID_PATTERN)).max(100),
  }),
  bodyHash: z.string().max(32),
  // The post's media is still processing, so send it along.
  media: z.boolean().optional(),
})

const MediaRequest = z.object({ id: z.string().regex(THING_ID_PATTERN) })

/** One new comment, rendered, with when it was posted so the island can pace it. */
export interface LiveItem {
  id: string
  createdUtc: number
  node: ReactNode
}

interface ThreadPollResult {
  /** Newest first. */
  items: LiveItem[]
  cursor: { since: number; seen: string[] }
  bodyHash: string
  /** Set only when the post's body changed since `bodyHash`. */
  body: { node: ReactNode } | null
  numComments: number
  /** Only when the request asked for it. */
  media?: PendingMediaResult
}

/**
 * New comments and the post's current body, rendered on the server. The thread
 * island calls this on a timer, so the browser never sees Reddit's JSON.
 */
export async function pollThreadLive(input: unknown): Promise<ActionResult<ThreadPollResult>> {
  const parsed = Request.safeParse(input)
  if (!parsed.success) return invalid()
  const { id, cursor, bodyHash, media } = parsed.data

  return runAction(
    async () => {
      const [poll, { blurNsfw }] = await Promise.all([pollThread(id, cursor), getSettings()])
      const now = Date.now()
      const changed = poll.bodyHash !== bodyHash
      const avatars = await loadAvatars(poll.comments.map(({ comment }) => comment.authorId))
      return {
        items: poll.comments.map(({ comment, replyTo }) => ({
          id: comment.id,
          createdUtc: comment.createdUtc,
          node: (
            <ViewTransition default="none" enter="slide-up">
              <li>
                <ThreadComment
                  avatar={
                    comment.authorId ? (
                      <AuthorAvatar avatars={avatars} blurNsfw={blurNsfw} id={comment.authorId} />
                    ) : undefined
                  }
                  comment={comment}
                  depth={0}
                  now={now}
                  readOnly={false}
                  replyTo={replyTo}
                />
              </li>
            </ViewTransition>
          ),
        })),
        cursor: poll.cursor,
        bodyHash: poll.bodyHash,
        body: changed
          ? {
              node: poll.post.body ? (
                <PostBodyText html={poll.post.body} reveal={bodyReveal(poll.post, blurNsfw)} />
              ) : null,
            }
          : null,
        numComments: poll.post.numComments,
        ...(media ? { media: drawPendingMedia(poll.post, blurNsfw, now) } : {}),
      }
    },
    { keepPage: true },
  )
}

/** A post's media, for one Reddit still processes on a thread that isn't watched. One Reddit call. */
export async function pollPostMedia(input: unknown): Promise<ActionResult<PendingMediaResult>> {
  const parsed = MediaRequest.safeParse(input)
  if (!parsed.success) return invalid()

  return runAction(
    async () => {
      const [post, { blurNsfw }] = await Promise.all([readPost(parsed.data.id), getSettings()])
      return drawPendingMedia(post, blurNsfw, Date.now())
    },
    { keepPage: true },
  )
}
