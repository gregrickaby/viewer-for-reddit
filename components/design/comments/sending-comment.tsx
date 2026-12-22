import { Avatar } from '@/components/design/people/avatar'

import styles from './sending-comment.module.css'

/**
 * A comment on its way to Reddit: the writer's picture and name, "sending…" and the text, at
 * full strength with no buttons. It has no `<article>`, so nothing reads it as a comment yet.
 *
 * @summary a comment that is being sent
 */
export function SendingComment({
  author,
  text,
}: {
  /** The reader's name, without `u/`. */
  author: string
  /** What they wrote, shown as plain text. */
  text: string
}) {
  return (
    <div className={styles.comment}>
      <p className={styles.who}>
        <span className={styles.avatar}>
          <Avatar size={32} />
        </span>
        <span className={styles.name}>u/{author}</span> · sending…
      </p>
      <p className={styles.text}>{text}</p>
    </div>
  )
}
