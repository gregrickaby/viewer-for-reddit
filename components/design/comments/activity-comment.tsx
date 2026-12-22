import type { Route } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { DistinguishedMark, Flair, type FlairProps } from '@/components/design/people/author-marks'
import { Avatar } from '@/components/design/people/avatar'
import { hasContent } from '@/components/design/ui/has-content'
import { Icon } from '@/components/design/ui/icon'
import { communityParts, isProfileCommunity } from '@/lib/format'
import type { Removal } from '@/lib/view-models'

import styles from './activity-comment.module.css'

interface ActivityCommentProps {
  /**
   * The community the comment was made in: its name without `r/`, where it links, and its
   * picture and color. Without it the row shows no community, only the post's title.
   */
  community?: { name: string; href: string; src?: string | null; color?: string | null }
  /** The title of the post the comment is under. */
  postTitle: string
  /** Where the post is, such as `/r/PlantClinic/comments/abc/title`. */
  postHref: string
  /** The commenter's name without `u/`. Null for a deleted account: the line shows `[deleted]`. */
  author: string | null
  /** Where the commenter's name goes, such as `/user/fernfan`. Without it the name is plain text. */
  authorHref?: string
  /** Marks a commenter who wrote the post, as `OP` after the name. */
  op?: boolean
  /** Marks a comment a moderator or an admin distinguished. */
  distinguished?: 'moderator' | 'admin' | null
  /** The commenter's flair in this community, as a pill on its own line under the name. */
  flair?: FlairProps | null
  /** Moderators locked the comment: shows a lock icon after the name. */
  locked?: boolean
  /** The comment answers another comment, so the line reads "replied" and not "commented". */
  reply?: boolean
  /** The author of the comment being answered. A reply without it reads "replied" alone. */
  replyTo?: string | null
  /**
   * Stands for the words "replied to" and the name on a reply, in place of `replyTo`: for a name
   * that arrives later, a Suspense boundary around `ReplyLine`.
   */
  replyLine?: ReactNode
  /** How long ago, as it reads on screen, such as `18 hr. ago`. A client island may give a node that keeps counting. */
  time: ReactNode
  /** The exact time, as an ISO date, for the `<time>` element. */
  dateTime: string
  /** The full date as it reads on screen, shown on hover. */
  timeTitle?: string
  /** Where the comment's own page is. The whole row opens it. */
  permalink: string
  /** The comment's text, as a slot: `RedditHtml` or `FormattedText`. Never clamped. */
  body?: ReactNode
  /**
   * Set when the comment was deleted by its author or removed by a moderator: a line saying so
   * replaces the text, and of the actions only `more` is shown.
   */
  removal?: Removal | null
  /** The vote control, such as a `VoteComment`. A hidden score is the control's own choice. */
  vote?: ReactNode
  /** The Reply action. Locked and archived comments leave it out. */
  replyAction?: ReactNode
  /** The Share action. */
  share?: ReactNode
  /** The "..." button with the `Menu` it opens. */
  more?: ReactNode
  /** Turns Next's prefetch off with `false` on the links to the page they sit on. */
  prefetch?: false
}

/** What a reply's line says: `replied to <name>`, or `replied` without a name. */
export function ReplyLine({ name = null }: { name?: string | null }) {
  if (!name) return 'replied'
  return (
    <>
      replied to <strong className={styles.target}>{name}</strong>
    </>
  )
}

/**
 * One comment listed outside its thread, for a profile or a saved list: the community and the
 * post it answers, who wrote it and when, the whole text, and the vote, Reply, Share and "..."
 * actions. The line says `commented`, `replied to <name>`, or `replied` when the person
 * answered isn't known. A stretched link makes the whole row open the comment, and the other
 * links and the actions sit above it. It has no state and no handlers, so it renders on the
 * server. The list draws the dividers between rows.
 *
 * @summary a comment outside its thread, as a row in an activity list
 */
export function ActivityComment({
  author,
  authorHref,
  body,
  community,
  dateTime,
  distinguished = null,
  flair = null,
  locked = false,
  more,
  op = false,
  permalink,
  postHref,
  postTitle,
  prefetch,
  removal = null,
  reply = false,
  replyAction,
  replyLine,
  replyTo = null,
  share,
  time,
  timeTitle,
  vote,
}: ActivityCommentProps) {
  const name = author ?? '[deleted]'
  const anonymous = author === null
  const actions = [...(removal ? [] : [vote, replyAction, share]), more].some(hasContent)
  return (
    <article className={styles.row}>
      <Link
        aria-label={`Thread for ${name}'s comment on ${postTitle}`}
        className={styles.stretch}
        href={permalink as Route}
        prefetch={prefetch}
      />
      <div className={styles.credit}>
        <span aria-hidden="true" className={styles.picture}>
          {community && (community.src || isProfileCommunity(community.name)) ? (
            <Avatar size={24} src={community.src} />
          ) : (
            <span
              className={styles.icon}
              style={community?.color ? { color: community.color } : undefined}
            >
              <Icon name="community-fill" size={24} />
            </span>
          )}
        </span>
        <p className={styles.line}>
          {community ? (
            <>
              <Link className={styles.community} href={community.href as Route}>
                {communityParts(community.name)}
              </Link>
              <span aria-hidden="true" className={styles.dot}>
                •
              </span>
            </>
          ) : null}
          <Link className={styles.post} href={postHref as Route} prefetch={prefetch}>
            {postTitle}
          </Link>
        </p>
      </div>
      <div className={styles.who}>
        <p className={styles.byline}>
          {authorHref && !anonymous ? (
            <Link className={styles.author} href={authorHref as Route}>
              {name}
            </Link>
          ) : (
            <span className={styles.author}>{name}</span>
          )}
          {op && !anonymous ? (
            <abbr className={styles.op} title="Original poster">
              OP
            </abbr>
          ) : null}
          {distinguished && !anonymous ? (
            <DistinguishedMark distinguished={distinguished} noun="Comment" />
          ) : null}
          {locked ? (
            <span aria-label="Locked comment" className={styles.lock} role="img">
              <Icon name="lock-filled" size={16} />
            </span>
          ) : null}{' '}
          {reply ? (replyLine ?? <ReplyLine name={replyTo} />) : 'commented'}
          <span aria-hidden="true" className={styles.dot}>
            •
          </span>
          <time dateTime={dateTime} title={timeTitle}>
            {time}
          </time>
        </p>
        {flair && !anonymous ? <Flair flair={flair} /> : null}
      </div>
      {removal ? (
        <p className={styles.gone}>
          <Icon name="trash" size={16} />
          {removal === 'deleted' ? 'Comment deleted by user' : 'Comment removed'}
        </p>
      ) : body ? (
        <div className={styles.body}>{body}</div>
      ) : null}
      {actions ? (
        <div aria-label="Comment actions" className={styles.actions} role="group">
          {removal ? null : vote}
          {removal ? null : replyAction}
          {!removal && hasContent(share) ? share : null}
          {more}
        </div>
      ) : null}
    </article>
  )
}
