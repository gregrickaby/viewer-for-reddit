import { unstable_rethrow } from 'next/navigation'
import { Suspense, type ReactNode } from 'react'

import { ActivityComment, ReplyLine } from '@/components/design/comments/activity-comment'
import { CompactPostCard } from '@/components/design/post/compact-post-card'
import { PostCard } from '@/components/design/post/post-card'
import { Action } from '@/components/design/ui/action'
import { FormattedText } from '@/components/design/ui/formatted-text'
import { CommentMenu } from '@/components/islands/comment-menu'
import { LiveTime } from '@/components/islands/live-time'
import { PostCardHost } from '@/components/islands/post-card-host'
import { Share } from '@/components/islands/share'
import { Vote } from '@/components/islands/vote'
import { RedditHtml } from '@/components/reddit-html'
import { uniqueBy } from '@/lib/feed/unique-by'
import { absoluteTime, communityPath, isoTime, timeAgo } from '@/lib/format'
import { isCommentFullname } from '@/lib/reddit/names'
import { getReplyTargets } from '@/lib/reddit/reply-targets'
import type { FeedView } from '@/lib/settings'
import { commentPostId, fullnameOf } from '@/lib/view-models'
import type { CommentView, ListItem } from '@/lib/view-models'

import styles from './activity-list.module.css'
import feed from './feed.module.css'
import { slotsOf } from './home-posts'
import { mapCompactCard, mapPostCard } from './map-post-card'

interface ActivityProps {
  items: ListItem[]
  view: FeedView
  blurNsfw: boolean
  now: number
}

function CommentRow({
  comment,
  now,
  replyLine,
}: {
  comment: CommentView
  now: number
  replyLine?: ReactNode
}) {
  const gone = comment.removal !== null
  const locked = comment.flags.locked || comment.flags.archived
  const subreddit = comment.context?.subreddit ?? /^\/r\/([^/]+)/.exec(comment.permalink)?.[1] ?? ''
  const title = comment.context?.postTitle ?? 'a post'
  const postId = commentPostId(comment)

  return (
    <ActivityComment
      author={comment.author}
      authorHref={comment.author ? `/user/${comment.author}` : undefined}
      body={
        comment.body ? (
          <FormattedText>
            <RedditHtml html={comment.body} />
          </FormattedText>
        ) : null
      }
      community={subreddit ? { href: communityPath(subreddit), name: subreddit } : undefined}
      dateTime={isoTime(comment.createdUtc)}
      distinguished={comment.distinguished}
      flair={comment.flair}
      locked={comment.flags.locked}
      more={
        // A gone comment keeps its menu only while saved, so it can be taken off the list.
        gone && !comment.saved ? undefined : (
          <CommentMenu
            about={`comment on ${title}, ${timeAgo(comment.createdUtc, now)}`}
            editPanelId={null}
            fullname={comment.fullname}
            gone={gone}
            id={comment.id}
            key={String(comment.saved)}
            mine={comment.mine && postId !== ''}
            permalink={comment.permalink}
            post={comment.postFullname}
            postId={postId}
            saved={comment.saved}
          />
        )
      }
      op={comment.flags.isSubmitter}
      permalink={comment.permalink}
      postHref={comment.context?.postPermalink ?? comment.permalink}
      postTitle={title}
      removal={comment.removal}
      reply={isCommentFullname(comment.parentFullname ?? '')}
      replyAction={
        locked || gone ? undefined : (
          <Action href={comment.permalink} icon="comment" label="Reply" place="comment" />
        )
      }
      replyLine={replyLine}
      share={<Share permalink={comment.permalink} place="comment" title={title} />}
      time={<LiveTime now={now} utc={comment.createdUtc} />}
      timeTitle={absoluteTime(comment.createdUtc)}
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

async function ArrivingReply({
  parent,
  targets,
}: {
  parent: string
  targets: Promise<Map<string, string>>
}) {
  return <ReplyLine name={(await targets).get(parent)} />
}

/**
 * The `<li>`s of a list of posts and comments (saved items, a profile): the first page and each
 * page the infinite feed appends. Posts are the Home feed's cards, in the reader's Card or
 * Compact view and without the author; comments are `ActivityComment` rows. One `/api/info`
 * request names the people the page's replies answer. The rows don't wait for it: each reply
 * reads "replied" until its name arrives.
 */
export function ActivityItems({ items, view, blurNsfw, now }: ActivityProps) {
  const rows = uniqueBy(items, fullnameOf)
  // Started once and left unawaited, so every row shares the one request.
  const targets = getReplyTargets(
    rows.flatMap((item) => {
      const parent = item.kind === 'comment' ? (item.comment.parentFullname ?? '') : ''
      return isCommentFullname(parent) ? [parent] : []
    }),
  ).catch((error: unknown) => {
    unstable_rethrow(error)
    return new Map<string, string>()
  })

  return rows.map((item) => {
    if (item.kind === 'comment') {
      const { comment } = item
      const parent = comment.parentFullname ?? ''
      return (
        <li className={styles.comment} data-fullname={comment.fullname} key={comment.fullname}>
          <CommentRow
            comment={comment}
            now={now}
            replyLine={
              isCommentFullname(parent) ? (
                <Suspense fallback={<ReplyLine />}>
                  <ArrivingReply parent={parent} targets={targets} />
                </Suspense>
              ) : undefined
            }
          />
        </li>
      )
    }
    const { post } = item
    const options = { blurNsfw, now, slots: slotsOf(post) }
    return (
      <li className={styles.post} data-fullname={post.fullname} key={post.fullname}>
        <PostCardHost fullname={post.fullname} id={post.id}>
          {view === 'compact' ? (
            <CompactPostCard {...mapCompactCard(post, options)} />
          ) : (
            <PostCard {...mapPostCard(post, options)} />
          )}
        </PostCardHost>
      </li>
    )
  })
}

/** A page of the list, or the notice when it is empty. */
export function ActivityList({
  empty,
  ...props
}: ActivityProps & { empty: { title: string; detail: string } }) {
  if (props.items.length === 0) {
    return (
      <div className={feed.notice}>
        <h2 className={feed.noticeTitle}>{empty.title}</h2>
        <p>{empty.detail}</p>
      </div>
    )
  }
  return (
    <ol className={styles.list} role="list">
      <ActivityItems {...props} />
    </ol>
  )
}
