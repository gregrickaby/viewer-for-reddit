import type { Route } from 'next'
import Link from 'next/link'
import { Children, isValidElement, type ReactNode } from 'react'

import { DistinguishedMark, Flair, type FlairProps } from '@/components/design/author-marks'
import { Avatar } from '@/components/design/avatar'
import { Icon } from '@/components/design/icon'

import styles from './comment.module.css'

interface CommentProps {
  /** The comment's id, such as `k3x9a`. The root's id is `c-<id>`, so a link can jump to it. */
  id: string
  /** The author's name without `u/`. Null for a deleted account: the header shows `[deleted]`. */
  author: string | null
  /** Where the author's name goes, such as `/user/fernfan`. Without it the name is plain text. */
  authorHref?: string
  /** The author's picture. Without one, a person icon fills the circle. */
  avatar?: string | null
  /** Marks the author of the post the comment is under, as `OP` after the name. */
  op?: boolean
  /** Marks a comment a moderator or an admin distinguished, as an icon and a label after the name. */
  distinguished?: 'moderator' | 'admin' | null
  /** The author's flair in this community, as a pill on its own line under the name. */
  flair?: FlairProps | null
  /** How long ago the comment was made, as it reads on screen, such as `3 hr. ago`. */
  time: string
  /** The exact time, as an ISO date, for the `<time>` element. */
  dateTime: string
  /** Where the comment's own page is, such as `/r/PlantClinic/comments/abc/title/k3x9a`. The time links to it. */
  permalink: string
  /** The score, or `'hidden'` when the community hides it. It goes to `data-comment-score` only; the `vote` slot shows it. */
  score: number | 'hidden'
  /**
   * How deep the comment is from the top of its list: 0 for the first level shown. It is not
   * Reddit's own depth, which differs when a thread opens from a comment link.
   */
  depth: number
  /** The comment's text, as a slot: `RedditHtml` in the app. */
  body: ReactNode
  /** The vote control, such as a `VoteComment`. */
  vote: ReactNode
  /** The Reply action: an `Action` with the `comment` icon and the text "Reply". */
  reply: ReactNode
  /** The Share action. It is not shown under 768px. */
  share: ReactNode
  /** The "..." button with the `Menu` it opens. */
  more: ReactNode
  /**
   * The replies, as `Comment`s one level deeper: each goes in its own list item under this
   * comment. With none and `collapsed` off, the comment has no fold circle or thread line.
   */
  replies?: ReactNode
  /**
   * A `CommentMore` that takes the place of the replies when this comment is on the last level
   * the list is wide enough to show: the replies are then hidden and this shows instead. Give it
   * to every comment that has replies, or the limit doesn't apply to that comment. Without it
   * the replies always show.
   */
  deeper?: ReactNode
  /** Starts the comment folded: only the header shows, and the circle opens it. It works with no replies too. */
  collapsed?: boolean
}

function CommentHeader({
  author,
  authorHref,
  avatar,
  dateTime,
  distinguished,
  flair,
  op,
  permalink,
  time,
}: Pick<
  CommentProps,
  | 'author'
  | 'authorHref'
  | 'avatar'
  | 'dateTime'
  | 'distinguished'
  | 'flair'
  | 'op'
  | 'permalink'
  | 'time'
>) {
  const name = author ?? '[deleted]'
  return (
    <header className={styles.header}>
      <span className={styles.avatar}>
        <Avatar size={32} src={avatar} />
      </span>
      <div className={flair ? `${styles.about} ${styles.withFlair}` : styles.about}>
        <p className={styles.who}>
          {authorHref && author ? (
            <Link className={styles.name} href={authorHref as Route}>
              <span className={styles.nameText}>{name}</span>
            </Link>
          ) : (
            <span className={styles.name}>{name}</span>
          )}
          {op ? (
            <abbr className={styles.op} title="Original poster">
              OP
            </abbr>
          ) : null}
          {distinguished ? (
            <DistinguishedMark distinguished={distinguished} noun="Comment" />
          ) : null}
          <span aria-hidden="true" className={styles.dot}>
            •
          </span>
          <Link className={styles.time} href={permalink as Route}>
            <time dateTime={dateTime}>{time}</time>
          </Link>
        </p>
        {flair ? <Flair flair={flair} /> : null}
      </div>
    </header>
  )
}

function CommentBody({ children }: { children: ReactNode }) {
  return <div className={styles.body}>{children}</div>
}

function CommentActions({
  more,
  reply,
  share,
  vote,
}: Pick<CommentProps, 'more' | 'reply' | 'share' | 'vote'>) {
  return (
    <div aria-label="Comment actions" className={styles.actions} role="group">
      {vote}
      {reply}
      <div className={styles.share}>{share}</div>
      {more}
    </div>
  )
}

function CommentFold({ author }: { author: string | null }) {
  return (
    <summary aria-label={`Comment thread by ${author ?? '[deleted]'}`} className={styles.summary}>
      <span aria-hidden="true" className={styles.line} />
      <span aria-hidden="true" className={styles.fold}>
        <span className={styles.disc}>
          <span className={`${styles.glyph} ${styles.minus}`}>
            <Icon name="subtract-circle" size={16} />
          </span>
          <span className={`${styles.glyph} ${styles.plus}`}>
            <Icon name="add-circle" size={16} />
          </span>
        </span>
      </span>
    </summary>
  )
}

/**
 * One comment: the author's picture and name, with OP, MOD or ADMIN marks and the time, flair
 * on its own line, the text, and the action row. It has no state and no handlers, so it renders
 * on the server: the text, vote, Reply, Share and "..." come in as slots. The picture is 24px
 * under 768px and 32px from there, and Share is shown only from 768px. A deleted account shows
 * `[deleted]` as plain text.
 *
 * With replies, or folded by default, the part under the header is a `<details>`: a thread line
 * runs down the replies, with a fold circle beside the action row, and the header stays when it
 * folds. It works without JavaScript. Replies nest as lists, each reply a `Comment` one level
 * deeper. In a `CommentThread`, the list's width decides how many levels show: the comment on the
 * last one swaps its replies for `deeper`.
 *
 * @summary a comment with its author line, flair, text and action row
 */
export function Comment({
  author,
  authorHref,
  avatar,
  body,
  dateTime,
  depth,
  distinguished = null,
  flair = null,
  id,
  more,
  op = false,
  permalink,
  collapsed = false,
  deeper,
  replies,
  reply,
  score,
  share,
  time,
  vote,
}: CommentProps) {
  const items = Children.toArray(replies)
  const deeperItems = Children.toArray(deeper)
  const foldable = collapsed || items.length > 0 || deeperItems.length > 0
  const content = (
    <>
      <CommentBody>{body}</CommentBody>
      <CommentActions more={more} reply={reply} share={share} vote={vote} />
      {items.length ? (
        <ul className={styles.replies} role="list">
          {items.map((item, index) => (
            <li key={isValidElement(item) ? item.key : index}>{item}</li>
          ))}
        </ul>
      ) : null}
      {deeperItems.length ? (
        <ul className={`${styles.replies} ${styles.deeper}`} role="list">
          {deeperItems.map((item, index) => (
            <li key={isValidElement(item) ? item.key : index}>{item}</li>
          ))}
        </ul>
      ) : null}
    </>
  )
  return (
    <article
      aria-label={`Comment by ${author ?? '[deleted]'}`}
      className={styles.comment}
      data-comment-author={author ?? undefined}
      data-comment-depth={depth}
      data-comment-score={score}
      id={`c-${id}`}
    >
      <CommentHeader
        author={author}
        authorHref={authorHref}
        avatar={avatar}
        dateTime={dateTime}
        distinguished={distinguished}
        flair={flair}
        op={op}
        permalink={permalink}
        time={time}
      />
      {foldable ? (
        <details className={styles.details} open={!collapsed}>
          <CommentFold author={author} />
          {content}
        </details>
      ) : (
        content
      )}
    </article>
  )
}
