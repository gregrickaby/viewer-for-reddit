import type { ReactElement, ReactNode } from 'react'

import { postComment } from '@/app/actions/comments'
import { Comment, ReplyToggle } from '@/components/design/comments/comment'
import { CommentBox } from '@/components/design/comments/comment-box'
import { CommentMore } from '@/components/design/comments/comment-more'
import { CommentThread } from '@/components/design/comments/comment-thread'
import { ButtonLink } from '@/components/design/ui/button'
import { FormattedText } from '@/components/design/ui/formatted-text'
import { CommentEdit } from '@/components/islands/comment-edit'
import { CommentMenu } from '@/components/islands/comment-menu'
import { CommentText } from '@/components/islands/comment-text'
import { COMMENT_MAX_CHARS, placeholderFor } from '@/components/islands/composer-copy'
import { LinkPendingHint } from '@/components/islands/link-pending-hint'
import { LiveTime } from '@/components/islands/live-time'
import { ReplyBox } from '@/components/islands/reply-box'
import { TranslateButton } from '@/components/islands/translate-button'
import { Vote } from '@/components/islands/vote'
import { AuthorAvatar } from '@/components/thread/author-avatar'
import { formAction } from '@/lib/actions/form-action'
import { absoluteTime, isoTime, timeAgo } from '@/lib/format'
import type { Avatars } from '@/lib/reddit/avatars'
import { expandMoreHref, nextMoreToken, type ThreadQuery } from '@/lib/url-state'
import { commentPostId } from '@/lib/view-models'
import type { CommentNode, CommentView, MoreNode } from '@/lib/view-models'

import styles from './comment-tree.module.css'

interface TreeContext {
  /** The post's own path, for "continue this thread" links. */
  postPath: string
  /** The URL being viewed (post, or single thread), for "load more" links. */
  threadBase: string
  query: ThreadQuery
  now: number
  /** The signed-in username, for pending comments. */
  me: string
  /** The post is locked or archived: no voting or replying anywhere. */
  readOnly: boolean
  focusCommentId: string | null
  /** The authors' pictures. Left out, everyone has the generic icon. */
  avatars?: Avatars
  blurNsfw?: boolean
}

/** A comment tree: Server Components all the way down; only actions hydrate. */
export function CommentTree({ nodes, ctx }: { nodes: CommentNode[]; ctx: TreeContext }) {
  return <CommentThread label="Comments">{nodesOf(nodes, 0, ctx)}</CommentThread>
}

function nodesOf(nodes: CommentNode[], depth: number, ctx: TreeContext): ReactElement[] {
  return nodes.flatMap((node) => {
    if (node.kind === 'more') {
      const link = moreLink(node, ctx)
      return link ? [link] : []
    }
    const { comment } = node
    return [
      <ThreadComment
        avatar={
          ctx.avatars && comment.authorId ? (
            <AuthorAvatar avatars={ctx.avatars} blurNsfw={ctx.blurNsfw} id={comment.authorId} />
          ) : undefined
        }
        comment={comment}
        deeper={
          node.replies.length > 0 ? (
            <CommentMore
              href={`${ctx.postPath}/${comment.id}`}
              key={`deeper-${comment.id}`}
              prefetch={false}
            />
          ) : undefined
        }
        depth={depth}
        key={comment.id}
        linked={comment.id === ctx.focusCommentId}
        me={ctx.me}
        now={ctx.now}
        readOnly={ctx.readOnly}
        replies={nodesOf(node.replies, depth + 1, ctx)}
      />,
    ]
  })
}

/**
 * One comment on the design `Comment`, with its islands as slots: the vote, a reply box that
 * posts a form, and the options menu.
 */
export function ThreadComment({
  avatar,
  comment,
  depth,
  now,
  readOnly,
  replies,
  deeper,
  linked = false,
  me = '',
  replyTo,
}: {
  comment: CommentView
  depth: number
  now: number
  readOnly: boolean
  replies?: ReactNode
  deeper?: ReactNode
  linked?: boolean
  /** The signed-in username, for a pending reply. */
  me?: string
  /** The author this comment answers, for a comment shown out of place. */
  replyTo?: string | null
  /** The author's picture, for an `AuthorAvatar`. */
  avatar?: ReactElement
}) {
  const gone = comment.removal !== null
  const locked = readOnly || comment.flags.locked || comment.flags.archived
  const canReply = !locked && !gone
  const canEdit = comment.mine && !locked && !gone && comment.bodyMarkdown !== null
  const editId = `edit-${comment.id}`

  return (
    <Comment
      author={comment.author}
      authorHref={comment.author ? `/user/${comment.author}` : undefined}
      avatar={avatar}
      body={
        comment.body ? (
          <div className={styles.own}>
            <div className={styles.text}>
              <FormattedText>
                {replyTo ? <p>Replying to u/{replyTo}</p> : null}
                <CommentText html={comment.body} thing={comment.fullname} />
              </FormattedText>
            </div>
            {canEdit || comment.mine ? (
              <div className={styles.owner}>
                {canEdit ? (
                  <details className={styles.edit} id={editId}>
                    <summary className={`${styles.action} ${styles.editSummary}`}>Edit</summary>
                    <CommentEdit
                      initial={comment.bodyMarkdown!}
                      shown={comment.body}
                      thing={comment.fullname}
                    />
                  </details>
                ) : null}
                {comment.mine ? (
                  <noscript>
                    <button
                      className={styles.action}
                      popoverTarget={`delete-${comment.id}`}
                      type="button"
                    >
                      Delete
                    </button>
                  </noscript>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null
      }
      collapsed={comment.flags.collapsed}
      dateTime={isoTime(comment.createdUtc)}
      deeper={deeper}
      depth={depth}
      distinguished={comment.distinguished}
      edited={
        comment.editedUtc
          ? { dateTime: isoTime(comment.editedUtc), title: absoluteTime(comment.editedUtc) }
          : null
      }
      flair={comment.flair}
      id={comment.id}
      linked={linked}
      locked={comment.flags.locked}
      more={
        <>
          <CommentMenu
            about={`comment by ${comment.author ?? '[deleted]'}, ${timeAgo(comment.createdUtc, now)}`}
            editPanelId={canEdit ? editId : null}
            fullname={comment.fullname}
            gone={gone}
            id={comment.id}
            key={String(comment.saved)}
            mine={comment.mine}
            permalink={comment.permalink}
            post={comment.postFullname}
            postId={commentPostId(comment)}
            saved={comment.saved}
          />
          {comment.body ? <TranslateButton fullname={comment.fullname} /> : null}
        </>
      }
      op={comment.flags.isSubmitter}
      permalink={comment.permalink}
      prefetch={false}
      removal={comment.removal}
      replies={replies}
      reply={canReply ? <ReplyToggle /> : null}
      replyBox={
        canReply ? (
          <ReplyBox
            fallback={
              <CommentBox
                action={formAction(postComment)}
                fields={<input name="parent" type="hidden" value={comment.fullname} />}
                id={`text-${comment.fullname}`}
                label="Reply"
                maxLength={COMMENT_MAX_CHARS}
                placeholder={placeholderFor(comment.fullname)}
                submitLabel="Reply"
              />
            }
            me={me}
            parent={comment.fullname}
          />
        ) : null
      }
      score={comment.scoreHidden ? 'hidden' : comment.score}
      stickied={comment.flags.stickied}
      time={<LiveTime now={now} utc={comment.createdUtc} />}
      vote={
        <Vote
          disabled={locked || gone}
          fullname={comment.fullname}
          hideScore={comment.scoreHidden}
          key={`${comment.likes}:${comment.score}`}
          likes={comment.likes}
          place="comment"
          score={comment.score}
        />
      }
    />
  )
}

/**
 * "N more replies" expands in place through the URL; "Continue this thread" (Reddit's count-0
 * marker, or past the URL cap under a comment) opens the parent comment's own thread. Once one
 * list has had every call a page makes, what is left opens on Reddit.
 */
function moreLink(node: MoreNode, ctx: TreeContext): ReactElement | null {
  const parentComment = node.parentId.startsWith('t1_') ? node.parentId.slice(3) : null
  let expand: string | null = null
  if (node.count > 0 && node.children.length > 0) {
    const anchor = parentComment ? `c-${parentComment}` : 'comments'
    const token = nextMoreToken(ctx.query.more, node.id)
    // No click here can load more of it.
    if (node.spent) {
      const path = parentComment ? `${ctx.postPath}/${parentComment}` : ctx.postPath
      return (
        <ButtonLink
          href={`https://www.reddit.com${path}`}
          key={`more-${node.id}`}
          rel="noopener noreferrer"
          target="_blank"
          variant="secondary"
        >
          Open on Reddit
        </ButtonLink>
      )
    }
    // What it sits under goes just before it, so that loads first and it is served next.
    const under = node.under ?? []
    const above = (other: string) => under.indexOf(other.split('.')[0]!)
    const listed = [
      ...ctx.query.more.filter((other) => above(other) < 0),
      ...ctx.query.more
        .filter((other) => above(other) >= 0)
        .toSorted((a, b) => above(a) - above(b)),
    ]
    const ordered = { ...ctx.query, more: listed }
    expand = expandMoreHref(ctx.threadBase, ordered, token, anchor)
    // At the cap, a reply list under a comment has its own thread to open. The thread's own
    // has none, so the oldest expansion closes to make room.
    if (!expand && !parentComment) {
      const query = { ...ordered, more: listed.slice(1) }
      expand = expandMoreHref(ctx.threadBase, query, token, anchor)
    }
  }

  if (expand) {
    return (
      <CommentMore
        count={node.count}
        hint={<LinkPendingHint />}
        href={expand}
        key={`more-${node.id}`}
        prefetch={false}
      />
    )
  }
  if (!parentComment) return null
  return (
    <CommentMore
      href={`${ctx.postPath}/${parentComment}`}
      key={`more-${node.id}`}
      prefetch={false}
    />
  )
}
