import type { Route } from 'next'
import Image from 'next/image'
import Link from 'next/link'

import { Community } from '@/components/design/community/community'
import { BlurredCover } from '@/components/design/post/post-card'
import { Icon } from '@/components/design/ui/icon'
import { plural } from '@/lib/format'

import styles from './search-post.module.css'

interface SearchPostProps {
  /** The post's id, which keeps the title's id unique among rows. */
  postId: string
  /** Where the row goes, usually `/r/<community>/comments/<id>/<slug>`. */
  href: string
  /** The post's title, which links to the post. */
  title: string
  /** The community's name without the `r/` prefix. */
  community: string
  /** The community's page, usually `/r/<name>`. */
  communityHref: string
  /** The community's picture, already passed through `safeMediaUrl()`. Without one, Reddit's round "r/" icon shows. */
  communitySrc?: string | null
  /** Blurs the community's picture. */
  communityBlurred?: boolean
  /** The community's own color for the "r/" icon. */
  communityColor?: string | null
  /** How long ago the post was made, such as `5 days ago`. */
  time: string
  /** The post's time as `YYYY-MM-DDTHH:mm:ssZ`, for the `time` element. */
  dateTime: string
  /** The post's score, or null when the community hides it: the row then shows only the comments. */
  score: number | null
  /** How many comments the post has. */
  commentCount: number
  /**
   * The small picture at the row's end: a file about as wide as the box (120px, or 240px for
   * dense screens). `blurred` is the already blurred copy that the cover shows. A post with no
   * picture leaves the box out.
   */
  thumb?: { src: string; blurred?: string } | null
  /** Covers the thumbnail with its blurred copy and a mark, as the compact card does for NSFW and spoilers. */
  gate?: boolean
  /** Marks the post NSFW. */
  nsfw?: boolean
  /** Marks the post as a spoiler. */
  spoiler?: boolean
}

/**
 * A post in search results, as reddit.com draws it: the community's picture and name with the
 * age, the title (three lines at most), and a line of votes and comments, with a small picture at
 * the end when the post has one. There is no vote, Save or Share button. The title's link
 * stretches over the whole row, so the row opens the post and the community link stays on top.
 * It is a list item: put it in `SearchSection`, or in a `ul`.
 *
 * @summary a search result post: community, title, counts and an optional thumbnail
 */
export function SearchPost({
  commentCount,
  community,
  communityColor,
  communityHref,
  communitySrc,
  communityBlurred,
  dateTime,
  gate = false,
  href,
  nsfw = false,
  postId,
  score,
  spoiler = false,
  thumb,
  time,
  title,
}: SearchPostProps) {
  const titleId = `search-post-${postId}`
  const counts = [
    score === null ? null : plural(score, 'vote'),
    plural(commentCount, 'comment'),
  ].filter((part) => part !== null)

  return (
    <li className={styles.row}>
      <div className={styles.credit}>
        <Community
          blurred={communityBlurred}
          color={communityColor}
          href={communityHref}
          name={community}
          size={24}
          src={communitySrc}
        />
        <span aria-hidden="true" className={styles.dot}>
          ·
        </span>
        <time className={styles.time} dateTime={dateTime}>
          {time}
        </time>
      </div>

      <div className={styles.text}>
        <h3 className={styles.title} id={titleId}>
          <Link className={styles.link} href={href as Route}>
            {title}
          </Link>
        </h3>
        {nsfw || spoiler ? (
          <p className={styles.tags}>
            {nsfw ? (
              <span className={styles.nsfw}>
                <Icon name="nsfw" size={12} />
                NSFW
              </span>
            ) : null}
            {spoiler ? (
              <span className={styles.spoiler}>
                <Icon name="spoiler" size={12} />
                Spoiler
              </span>
            ) : null}
          </p>
        ) : null}
        <p className={styles.counts}>{counts.join(' · ')}</p>
      </div>

      {thumb ? (
        <div aria-hidden="true" className={styles.thumbnail}>
          {gate ? (
            <>
              <BlurredCover src={thumb.blurred} />
              <span className={styles.scrim} />
              <span className={styles.warning}>
                <Icon name={spoiler ? 'spoiler' : 'nsfw'} size={24} />
              </span>
            </>
          ) : (
            <Image alt="" fill sizes="120px" src={thumb.src} unoptimized />
          )}
        </div>
      ) : null}
    </li>
  )
}
