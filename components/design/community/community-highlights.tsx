import type { Route } from 'next'
import Image from 'next/image'
import Link from 'next/link'

import { Avatar } from '@/components/design/people/avatar'
import { Icon } from '@/components/design/ui/icon'
import { plural } from '@/lib/format'

import styles from './community-highlights.module.css'

export interface CommunityHighlight {
  /** The post's id, which keys the list. */
  id: string
  /** The post's title. */
  title: string
  /** Where the post opens, such as `/r/reactjs/comments/abc/title`. */
  href: string
  /** The post's score. Leave it out when the score is hidden: only the comments show. */
  votes?: number
  /** The post's comment count. */
  comments: number
  /** The post's small picture, already passed through `safeMediaUrl()`, or null for none. */
  thumbnail: string | null
  /** Marks the post NSFW, which hides its picture. */
  nsfw?: boolean
  /** Marks the post a spoiler, which hides its picture. */
  spoiler?: boolean
  /** Who posted it: the name without `u/`, and the picture, or the person icon without one. */
  author: { name: string; src?: string | null }
}

interface CommunityHighlightsProps {
  /** The pinned posts, in order. An empty list draws nothing. */
  items: CommunityHighlight[]
  /** Starts with the row folded, so only the heading shows. It is open without it. */
  folded?: boolean
}

/**
 * The pinned posts of a community, as a row of cards under a "Community highlights" heading
 * (an `h2`; the page's `h1` is the community name). The heading row is the summary of a
 * `<details>` that is open by default (`folded` starts it closed), so it folds without JavaScript. The row scrolls and
 * snaps; each card is 174px wide or more and they share spare width. A card 260px or wider
 * puts a 120px picture at its left, with the title, counts and the author at its right; a
 * narrower one lays the title over its picture on a dark gradient. A post that is NSFW or a
 * spoiler, or has no picture, draws no picture. The whole card is one link to the post, so the
 * author's name is text.
 *
 * @summary a community's pinned posts as a foldable, scrolling row of cards
 */
export function CommunityHighlights({ folded = false, items }: CommunityHighlightsProps) {
  if (items.length === 0) return null
  return (
    <details className={styles.root} open={!folded}>
      <summary className={styles.summary}>
        <h2 className={styles.heading}>
          <Icon name="pin" size={16} />
          Community highlights
        </h2>
        <span aria-hidden="true" className={styles.chevron}>
          <Icon name="chevron-down" size={12} />
        </span>
      </summary>
      <ul className={styles.list}>
        {items.map((item) => {
          const picture = item.thumbnail && !item.nsfw && !item.spoiler ? item.thumbnail : null
          return (
            <li className={styles.item} key={item.id}>
              <Link
                className={picture ? styles.card : `${styles.card} ${styles.plain}`}
                href={item.href as Route}
                transitionTypes={['nav-forward']}
              >
                {picture ? (
                  <span aria-hidden="true" className={styles.thumbnail}>
                    <Image alt="" fill sizes="240px" src={picture} unoptimized />
                  </span>
                ) : null}
                <div className={styles.text}>
                  <h3 className={styles.title}>{item.title}</h3>
                  <div className={styles.counts}>
                    {item.votes === undefined ? null : (
                      <>
                        {plural(item.votes, 'vote')}
                        <span aria-hidden="true"> • </span>
                        <span className="visually-hidden">, </span>
                      </>
                    )}
                    {plural(item.comments, 'comment')}
                  </div>
                  <div className={styles.author}>
                    <Avatar size={24} src={item.author.src} />
                    <span className={styles.name}>{item.author.name}</span>
                  </div>
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
    </details>
  )
}
