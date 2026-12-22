import type { Route } from 'next'
import Image from 'next/image'
import Link from 'next/link'

import { Community } from '@/components/design/community/community'
import { BlurredCover } from '@/components/design/post/post-card'
import { Icon } from '@/components/design/ui/icon'
import { NsfwMark } from '@/components/design/ui/nsfw-mark'
import { plural } from '@/lib/format'

import styles from './recent-posts.module.css'

/** One post of the recent posts box. */
export interface RecentPost {
  /** The post's id, which keys the list. */
  id: string
  /** Where the post opens, such as `/r/pics/comments/abc/title`. */
  href: string
  /** The post's title. Two lines show. */
  title: string
  /** The community's name without the `r/` prefix. */
  community: string
  /** The community's page, usually `/r/<name>`. */
  communityHref: string
  /** The community's picture, already passed through `safeMediaUrl()`. */
  communitySrc?: string | null
  /** The community's own color for the "r/" icon. */
  communityColor?: string | null
  /** Blurs the community's picture. */
  communityBlurred?: boolean
  /** How long ago the post was made, such as `3 hr. ago`. */
  time: string
  /** The post's time as ISO 8601, for the `time` element. */
  dateTime: string
  /** The post's score, or null when the community hides it. */
  score: number | null
  /** How many comments the post has. */
  comments: number
  /** The small picture, or null for none. `blurred` is the copy a cover shows. */
  thumb?: { src: string; blurred?: string } | null
  /** Covers the picture, as for NSFW and spoilers. */
  gate?: boolean
  /** Marks the post NSFW. */
  nsfw?: boolean
  /** Marks the post a spoiler. */
  spoiler?: boolean
}

function Row({ post }: { post: RecentPost }) {
  const counts = [
    post.score === null ? null : plural(post.score, 'upvote'),
    plural(post.comments, 'comment'),
  ].filter((part) => part !== null)

  return (
    <li className={styles.item}>
      <article className={styles.row}>
        <div className={styles.credit}>
          <Community
            blurred={post.communityBlurred}
            color={post.communityColor}
            href={post.communityHref}
            name={post.community}
            src={post.communitySrc}
          />
          <span aria-hidden="true" className={styles.dot}>
            •
          </span>
          <time className={styles.time} dateTime={post.dateTime}>
            {post.time}
          </time>
        </div>

        <div className={styles.text}>
          {post.nsfw || post.spoiler ? (
            <p className={styles.tags}>
              {post.nsfw ? <NsfwMark /> : null}
              {post.spoiler ? (
                <span className={styles.spoiler}>
                  <Icon name="spoiler" size={12} />
                  Spoiler
                </span>
              ) : null}
            </p>
          ) : null}
          <h3 className={styles.title}>
            <Link className={styles.link} href={post.href as Route}>
              {post.title}
            </Link>
          </h3>
        </div>

        {post.thumb ? (
          <div aria-hidden="true" className={styles.thumbnail}>
            {post.gate ? (
              <>
                <BlurredCover src={post.thumb.blurred} />
                <span className={styles.scrim} />
                <span className={styles.warning}>
                  <Icon name={post.spoiler ? 'spoiler' : 'nsfw'} size={24} />
                </span>
              </>
            ) : (
              <Image alt="" fill sizes="84px" src={post.thumb.src} unoptimized />
            )}
          </div>
        ) : null}

        <p className={styles.counts}>{counts.join(' · ')}</p>
      </article>
    </li>
  )
}

/**
 * The posts the reader opened last, newest first, as reddit.com's Home sidebar draws them:
 * each with its community, age, title, a picture when it has one, and its counts. Clear is a
 * form, so it works before the app's scripts load.
 *
 * @summary the sidebar box of recently opened posts, with Clear
 */
export function RecentPosts({
  clearAction,
  posts,
}: {
  /** What the Clear button's form sends, usually a Server Action. */
  clearAction: (formData: FormData) => void | Promise<void>
  /** The posts, newest first. */
  posts: RecentPost[]
}) {
  return (
    <aside aria-label="Recent posts" className={styles.root} data-recent-posts="">
      <div className={styles.header}>
        <h2 className={styles.heading}>Recent posts</h2>
        <form action={clearAction}>
          <button className={styles.clear} type="submit">
            Clear
          </button>
        </form>
      </div>
      <ul className={styles.list} role="list">
        {posts.map((post) => (
          <Row key={post.id} post={post} />
        ))}
      </ul>
    </aside>
  )
}

/** The box while its posts load. */
export function RecentPostsSkeleton() {
  return (
    <div aria-hidden="true" className={styles.root} data-recent-posts="">
      <div className={styles.header}>
        <span className={`skeleton ${styles.headingSkeleton}`} />
      </div>
      {[0, 1, 2].map((row) => (
        <div className={styles.rowSkeleton} key={row}>
          <span className={`skeleton ${styles.lineSkeleton}`} />
          <span className={`skeleton ${styles.titleSkeleton}`} />
          <span className={`skeleton ${styles.lineSkeleton}`} />
        </div>
      ))}
    </div>
  )
}
