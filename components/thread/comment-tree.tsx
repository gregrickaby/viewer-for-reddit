import type { ReactElement, ReactNode } from 'react'

import { Comment } from '@/components/design/comment'
import { CommentMore } from '@/components/design/comment-more'
import { CommentThread } from '@/components/design/comment-thread'
import { FormattedText } from '@/components/design/formatted-text'
import { DesignCommentMenu } from '@/components/islands/design-comment-menu'
import { DesignLiveTime } from '@/components/islands/design-live-time'
import { DesignReplyDetails } from '@/components/islands/design-reply-details'
import { DesignVote } from '@/components/islands/design-vote'
import { LinkPendingHint } from '@/components/islands/link-pending-hint'
import { TranslateButton } from '@/components/islands/translate-button'
import { RedditHtml } from '@/components/reddit-html'
import { absoluteTime, isoTime } from '@/lib/format'
import { expandMoreHref, type ThreadQuery } from '@/lib/url-state'
import type { CommentNode, CommentView, MoreNode } from '@/lib/view-models'

import styles from './comment-tree.module.css'
import { ComposerForm } from './composer-form'

export interface TreeContext {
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

/** The post's id, from a comment's permalink. */
function postIdOf(comment: CommentView): string {
  return /\/comments\/([a-z0-9]+)\//.exec(comment.permalink)?.[1] ?? ''
}

/**
 * One comment on the design `Comment`, with its islands as slots: the vote, a Reply panel that
 * posts a form, and the options menu.
 */
export function ThreadComment({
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
      body={
        comment.body ? (
          <>
            <FormattedText>
              {replyTo ? <p>Replying to u/{replyTo}</p> : null}
              <RedditHtml html={comment.body} translatable />
            </FormattedText>
            {canEdit || comment.mine ? (
              <div className={styles.owner}>
                {canEdit ? (
                  <details className={styles.inline} id={editId}>
                    <summary className={`${styles.action} ${styles.editSummary}`}>Edit</summary>
                    <ComposerForm
                      initial={comment.bodyMarkdown!}
                      mode="edit"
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
          </>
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
          {comment.body ? (
            <TranslateButton fullname={comment.fullname} iconOnly place="comment" />
          ) : null}
          <DesignCommentMenu
            editPanelId={canEdit ? editId : null}
            fullname={comment.fullname}
            gone={gone}
            id={comment.id}
            key={String(comment.saved)}
            mine={comment.mine}
            permalink={comment.permalink}
            post={comment.postFullname}
            postId={postIdOf(comment)}
            saved={comment.saved}
          />
        </>
      }
      op={comment.flags.isSubmitter}
      permalink={comment.permalink}
      prefetch={false}
      removal={comment.removal}
      replies={replies}
      reply={
        canReply ? (
          <DesignReplyDetails
            fallback={<ComposerForm label="Reply" me={me} mode="reply" parent={comment.fullname} />}
            me={me}
            parent={comment.fullname}
          />
        ) : null
      }
      score={comment.scoreHidden ? 'hidden' : comment.score}
      stickied={comment.flags.stickied}
      time={<DesignLiveTime now={now} utc={comment.createdUtc} />}
      vote={
        <DesignVote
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
 * marker, or past the URL cap) opens the parent comment's own thread.
 */
function moreLink(node: MoreNode, ctx: TreeContext): ReactElement | null {
  const parentComment = node.parentId.startsWith('t1_') ? node.parentId.slice(3) : null
  const expand =
    node.count > 0 && node.children.length > 0
      ? expandMoreHref(
          ctx.threadBase,
          ctx.query,
          node.id,
          parentComment ? `c-${parentComment}` : 'comments',
        )
      : null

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
