import { Action } from '@/components/design/action'
import { ActivityComment } from '@/components/design/activity-comment'
import { CompactPostCard } from '@/components/design/compact-post-card'
import { FormattedText } from '@/components/design/formatted-text'
import { PostCard } from '@/components/design/post-card'
import { DesignCommentMenu } from '@/components/islands/design-comment-menu'
import { DesignLiveTime } from '@/components/islands/design-live-time'
import { DesignShare } from '@/components/islands/design-share'
import { DesignVote } from '@/components/islands/design-vote'
import { PostCardHost } from '@/components/islands/post-card-host'
import { RedditHtml } from '@/components/reddit-html'
import { designTimeAgo } from '@/lib/design-format'
import { absoluteTime, isoTime } from '@/lib/format'
import { isCommentFullname } from '@/lib/reddit/names'
import { getReplyTargets } from '@/lib/reddit/reply-targets'
import type { FeedView } from '@/lib/settings'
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

/** The post's id, from a comment's permalink. */
function postIdOf(comment: CommentView): string {
  return /\/comments\/([a-z0-9]+)\//.exec(comment.permalink)?.[1] ?? ''
}

function fullnameOf(item: ListItem): string {
  return item.kind === 'post' ? item.post.fullname : item.comment.fullname
}

/** Each item once, the first time it appears: Reddit's listings can repeat one. */
function unique(items: ListItem[]): ListItem[] {
  const seen = new Set<string>()
  return items.filter((item) => {
    const name = fullnameOf(item)
    return !seen.has(name) && seen.add(name)
  })
}

function CommentRow({
  comment,
  now,
  replyTo,
}: {
  comment: CommentView
  now: number
  replyTo: string | null
}) {
  const gone = comment.removal !== null
  const locked = comment.flags.locked || comment.flags.archived
  const subreddit = comment.context?.subreddit ?? /^\/r\/([^/]+)/.exec(comment.permalink)?.[1] ?? ''
  const title = comment.context?.postTitle ?? 'a post'
  const postId = postIdOf(comment)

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
      community={subreddit ? { href: `/r/${subreddit}`, name: subreddit } : undefined}
      dateTime={isoTime(comment.createdUtc)}
      distinguished={comment.distinguished}
      flair={comment.flair}
      locked={comment.flags.locked}
      more={
        <DesignCommentMenu
          about={`comment on ${title}, ${designTimeAgo(comment.createdUtc, now)}`}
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
      replyTo={replyTo}
      share={<DesignShare permalink={comment.permalink} place="comment" title={title} />}
      time={<DesignLiveTime now={now} utc={comment.createdUtc} />}
      timeTitle={absoluteTime(comment.createdUtc)}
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
 * The `<li>`s of a list of posts and comments (saved items, a profile): the first page and each
 * page the infinite feed appends. Posts are the Home feed's cards, in the reader's Card or
 * Compact view and without the author; comments are `ActivityComment` rows. One `/api/info`
 * request names the people the page's replies answer.
 */
export async function ActivityItems({ items, view, blurNsfw, now }: ActivityProps) {
  const rows = unique(items)
  const targets = await getReplyTargets(
    rows.flatMap((item) => {
      const parent = item.kind === 'comment' ? (item.comment.parentFullname ?? '') : ''
      return isCommentFullname(parent) ? [parent] : []
    }),
  )

  return rows.map((item) => {
    if (item.kind === 'comment') {
      const { comment } = item
      return (
        <li className={styles.comment} data-fullname={comment.fullname} key={comment.fullname}>
          <CommentRow
            comment={comment}
            now={now}
            replyTo={targets.get(comment.parentFullname ?? '') ?? null}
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
        <p className={feed.noticeTitle}>{empty.title}</p>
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
