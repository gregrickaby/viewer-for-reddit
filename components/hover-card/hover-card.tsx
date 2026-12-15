/* oxlint-disable nextjs/no-img-element -- a Reddit-hosted icon; see components/media/post-media.tsx */

import { RedditHtml } from '@/components/reddit-html'
import { absoluteTime, compactNumber, plural, timeAgo } from '@/lib/format'
import type { HoverCardData } from '@/lib/reddit/cards'

import styles from './hover-card.module.css'

/** The preview the hover card island shows for a subreddit or user link. */
export function HoverCardBody({
  card,
  blurNsfw,
  now,
}: {
  card: HoverCardData
  blurNsfw: boolean
  now: number
}) {
  if (card.kind === 'suspended') {
    return (
      <div className={styles.card}>
        <p className={styles.name}>{`u/${card.name}`}</p>
        <p className={styles.notice}>This account has been suspended by Reddit.</p>
      </div>
    )
  }

  if (card.kind === 'subreddit') {
    const { subreddit } = card
    return (
      <div className={styles.card}>
        <div className={styles.identity}>
          <Icon blurred={subreddit.nsfw && blurNsfw} fallback="r/" src={subreddit.icon} />
          <div className={styles.names}>
            <p className={styles.name}>
              {`r/${subreddit.name}`}
              {subreddit.nsfw ? <span className={styles.nsfw}>NSFW</span> : null}
            </p>
            {subreddit.title ? <p className={styles.title}>{subreddit.title}</p> : null}
          </div>
        </div>
        {subreddit.subscribers === null ? null : (
          <p className={styles.meta}>{plural(subreddit.subscribers, 'member')}</p>
        )}
        {subreddit.description ? (
          <RedditHtml className={styles.description} html={subreddit.description} />
        ) : null}
      </div>
    )
  }

  const { user } = card
  return (
    <div className={styles.card}>
      <div className={styles.identity}>
        <Icon
          blurred={user.nsfw && blurNsfw}
          fallback={user.name.slice(0, 1).toUpperCase()}
          src={user.icon}
        />
        <div className={styles.names}>
          <p className={styles.name}>
            {`u/${user.name}`}
            {user.nsfw ? <span className={styles.nsfw}>NSFW</span> : null}
          </p>
          <p className={styles.meta}>
            <span>{`${compactNumber(user.karma.total)} karma`}</span>
            <span title={absoluteTime(user.createdUtc)}>
              {`Joined ${timeAgo(user.createdUtc, now)} ago`}
            </span>
          </p>
        </div>
      </div>
    </div>
  )
}

/** A card that only explains why there's no preview: private, banned, missing, or rate-limited. */
export function HoverCardNotice({ message }: { message: string }) {
  return (
    <div className={styles.card}>
      <p className={styles.notice}>{message}</p>
    </div>
  )
}

function Icon({
  src,
  fallback,
  blurred,
}: {
  src: string | null
  fallback: string
  blurred: boolean
}) {
  if (!src) {
    return (
      <span aria-hidden="true" className={styles.iconFallback}>
        {fallback}
      </span>
    )
  }
  return (
    <img
      alt=""
      className={blurred ? `${styles.icon} ${styles.iconBlurred}` : styles.icon}
      height={48}
      src={src}
      width={48}
    />
  )
}
