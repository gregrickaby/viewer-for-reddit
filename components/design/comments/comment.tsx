import type { Route } from 'next'
import Link from 'next/link'
import { Children, isValidElement, type ReactNode } from 'react'

import { DistinguishedMark, Flair, type FlairProps } from '@/components/design/people/author-marks'
import { Avatar } from '@/components/design/people/avatar'
import action from '@/components/design/ui/action.module.css'
import { Icon } from '@/components/design/ui/icon'
import type { Removal } from '@/lib/view-models'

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
  /** How long ago the comment was made, as it reads on screen, such as `3 hr. ago`. A client island may give it as a node that keeps counting. */
  time: ReactNode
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
  /**
   * Set when the comment was deleted by its author or removed by a moderator: the text is
   * replaced by a line saying so, and the body, actions and the edited, pinned and locked marks
   * are not shown. Replies stay.
   */
  removal?: Removal | null
  /**
   * The comment a link points to: it is tinted, marked `data-focus` and `aria-current`, and
   * its replies stay untinted. A comment the address points to (`:target`) looks the same.
   */
  linked?: boolean
  /** The comment's text, as a slot: `RedditHtml` in the app. */
  body?: ReactNode
  /** The vote control, such as a `VoteComment`. Locked and archived comments pass it disabled. */
  vote?: ReactNode
  /** The Reply action: an `Action` with the `comment` icon and the text "Reply". Locked and archived comments leave it out. */
  reply?: ReactNode
  /**
   * The reply box, on its own row under the actions. It shows while the `reply` slot holds an
   * open `ReplyToggle`, without script too.
   */
  replyBox?: ReactNode
  /** The Share action. It is not shown under 768px. */
  share?: ReactNode
  /** The "..." button with the `Menu` it opens. Each slot may be left out and leaves no gap. */
  more?: ReactNode
  /** A moderator pinned the comment: shows `Stickied comment` in the header. */
  stickied?: boolean
  /** Moderators locked the comment: shows a lock icon in the header. */
  locked?: boolean
  /**
   * The comment was edited: shows `edited` after the time. `dateTime` is the exact time as an ISO
   * date and `title` the same time as it reads on screen, shown on hover and read after "edited".
   */
  edited?: { dateTime: string; title: string } | null
  /** Turns Next's prefetch off with `false` on the time's link, for a comment on the post it is shown on. */
  prefetch?: false
}

interface HeaderProps extends Pick<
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
> {
  edited?: CommentProps['edited']
  locked?: boolean
  prefetch?: false
  stickied?: boolean
}

/**
 * The color of a pin shown without its words: the writer's mark for an admin or a moderator,
 * else the header's own. A pin with its words keeps the body color whoever wrote it, as on
 * reddit.com.
 */
function pinTone(distinguished: HeaderProps['distinguished']) {
  if (distinguished === 'admin') return styles.pinAdmin
  if (distinguished === 'moderator') return styles.pinModerator
  return ''
}

function CommentHeader({
  author,
  authorHref,
  avatar,
  dateTime,
  distinguished,
  edited,
  flair,
  locked,
  op,
  permalink,
  prefetch,
  stickied,
  time,
}: HeaderProps) {
  const name = author ?? '[deleted]'
  const crowded = Boolean(edited || stickied || locked)
  const line = (
    <>
      <span className={styles.identity}>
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
        {distinguished ? <DistinguishedMark distinguished={distinguished} noun="Comment" /> : null}
      </span>
      <span className={styles.part}>
        <span aria-hidden="true" className={styles.dot}>
          •
        </span>
        <Link className={styles.time} href={permalink as Route} prefetch={prefetch}>
          <time dateTime={dateTime}>{time}</time>
        </Link>
      </span>
      {edited ? (
        <span className={styles.part}>
          <span aria-hidden="true" className={styles.dot}>
            •
          </span>
          <time className={styles.edited} dateTime={edited.dateTime}>
            <span aria-hidden="true" title={edited.title}>
              edited
            </span>
            <span className="visually-hidden">edited {edited.title}</span>
          </time>
        </span>
      ) : null}
      {stickied || locked ? (
        <span className={styles.part}>
          <span aria-hidden="true" className={styles.dot}>
            •
          </span>
          {stickied && locked ? (
            <span
              aria-label="Stickied comment"
              className={`${styles.status} ${pinTone(distinguished)}`}
              role="img"
            >
              <Icon name="pin-filled" size={16} />
            </span>
          ) : stickied ? (
            <span className={`${styles.status} ${styles.pinned}`}>
              <Icon name="pin-filled" size={16} />
              Stickied comment
            </span>
          ) : null}
          {locked ? (
            <span
              aria-label="Locked comment"
              className={`${styles.status} ${styles.gold}`}
              role="img"
            >
              <Icon name="lock-filled" size={16} />
            </span>
          ) : null}
        </span>
      ) : null}
    </>
  )
  return (
    <header className={styles.header}>
      <span className={styles.avatar}>
        <Avatar size={32} src={avatar} />
      </span>
      <div className={flair ? `${styles.about} ${styles.withFlair}` : styles.about}>
        {crowded ? (
          <p className={`${styles.who} ${styles.crowded}`}>
            <span className={styles.row}>{line}</span>
          </p>
        ) : (
          <p className={styles.who}>{line}</p>
        )}
        {flair ? <Flair flair={flair} /> : null}
      </div>
    </header>
  )
}

/** `alone` is set when no action row follows, which the linked comment's box needs to end under the text. */
function CommentBody({ alone, children }: { alone: boolean; children: ReactNode }) {
  return <div className={alone ? `${styles.body} ${styles.bodyOnly}` : styles.body}>{children}</div>
}

/** The line that takes the text's place in a deleted or removed comment. */
function CommentGone({ removal }: { removal: Removal }) {
  return (
    <p className={styles.gone}>
      <Icon name="trash" size={16} />
      {removal === 'deleted' ? 'Comment deleted by user' : 'Comment removed'}
    </p>
  )
}

function hasContent(node: ReactNode) {
  return Children.toArray(node).length > 0
}

function CommentActions({
  more,
  reply,
  share,
  vote,
}: Pick<CommentProps, 'more' | 'reply' | 'share' | 'vote'>) {
  if (![more, reply, share, vote].some(hasContent)) return null
  return (
    <div aria-label="Comment actions" className={styles.actions} role="group">
      {vote}
      {reply}
      {hasContent(share) ? <div className={styles.share}>{share}</div> : null}
      {more}
    </div>
  )
}

/**
 * The comment's Reply button, for the `reply` slot: a `<details>` that opens the `replyBox` row,
 * with or without script.
 */
export function ReplyToggle() {
  return (
    <details data-reply="">
      <summary className={`${action.action} ${action.comment} ${styles.replyToggle}`}>
        <Icon name="comment" size={16} />
        <span>Reply</span>
      </summary>
    </details>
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
 * on the server: the text, vote, Reply, Share and "..." come in as slots, and each may be left
 * out. The picture is 24px under 768px and 32px from there, and Share is shown only from 768px.
 * A deleted account shows `[deleted]` as plain text, with no flair or marks.
 *
 * The header can also say the comment was edited (with the full date on hover), pinned, or
 * locked. A pin with a lock shrinks to its icon. A deleted or removed comment (`removal`) shows a
 * line saying so where the text was, with no actions and none of those marks; its replies stay.
 * Archived and locked comments come from the slots: pass the vote disabled and leave Reply out.
 *
 * With replies, or folded by default, the part under the header is a `<details>`: a thread line
 * runs down the replies, with a fold circle beside the action row (or the deleted line), and the
 * header stays when it folds. It works without JavaScript. Replies nest as lists, each reply a
 * `Comment` one level deeper. In a `CommentThread`, the list's width decides how many levels
 * show: the comment on the last one swaps its replies for `deeper`.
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
  edited = null,
  flair = null,
  id,
  linked = false,
  locked = false,
  more,
  op = false,
  permalink,
  prefetch,
  collapsed = false,
  deeper,
  removal = null,
  replies,
  reply,
  replyBox,
  score,
  share,
  stickied = false,
  time,
  vote,
}: CommentProps) {
  const items = Children.toArray(replies)
  const deeperItems = Children.toArray(deeper)
  const foldable = collapsed || items.length > 0 || deeperItems.length > 0
  // One that can be replied to is a `<details>` from the start, with no fold control until it
  // has a reply, so the first reply remounts nothing in it: a box keeps what is typed.
  const wrapped = foldable || hasContent(replyBox)
  // A deleted account has no name to mark, so it carries no flair or marks.
  const anonymous = author === null
  const content = (
    <>
      {removal ? (
        <CommentGone removal={removal} />
      ) : (
        <>
          {hasContent(body) ? (
            <CommentBody alone={![more, reply, share, vote].some(hasContent)}>{body}</CommentBody>
          ) : null}
          <CommentActions more={more} reply={reply} share={share} vote={vote} />
          {hasContent(replyBox) ? <div className={styles.replyBox}>{replyBox}</div> : null}
        </>
      )}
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
      aria-current={linked ? 'true' : undefined}
      aria-label={`Comment by ${author ?? '[deleted]'}`}
      className={styles.comment}
      data-comment-author={author ?? undefined}
      data-comment-depth={depth}
      data-comment-score={score}
      data-focus={linked ? '' : undefined}
      id={`c-${id}`}
    >
      <CommentHeader
        author={author}
        authorHref={authorHref}
        avatar={avatar}
        dateTime={dateTime}
        distinguished={anonymous ? null : distinguished}
        edited={removal ? null : edited}
        flair={anonymous ? null : flair}
        locked={removal ? false : locked}
        op={anonymous ? false : op}
        permalink={permalink}
        prefetch={prefetch}
        stickied={removal ? false : stickied}
        time={time}
      />
      {wrapped ? (
        <details className={foldable ? styles.details : styles.leaf} open={!collapsed}>
          {foldable ? (
            <CommentFold author={author} />
          ) : (
            <summary aria-label="No replies" className={styles.noFold} />
          )}
          {content}
        </details>
      ) : (
        content
      )}
    </article>
  )
}
