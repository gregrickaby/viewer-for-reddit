import Image from 'next/image'

import { Icon } from '@/components/design/ui/icon'

import styles from './profile-header.module.css'

interface ProfileHeaderProps {
  /** The account name without the `u/` prefix. */
  name: string
  /** The account's picture, already passed through `safeMediaUrl()`, or null for the person icon. */
  avatar: string | null
  /** Shows the NSFW label next to `u/name`. */
  nsfw?: boolean
  /** Blurs the picture. */
  blurred?: boolean
  /** A line of explanation under `u/name`, such as for a suspended account. */
  note?: string
}

/**
 * The top of a profile page: a 64px round picture, the one `h1` (the account name) and `u/name`
 * under it. A `note` adds a line of explanation under them, as for a suspended account. It draws no
 * buttons: Follow and the facts belong to `ProfileAbout`. The space below belongs to the page.
 *
 * @summary the avatar, name and u/name of a profile page
 */
export function ProfileHeader({
  avatar,
  blurred = false,
  name,
  note,
  nsfw = false,
}: ProfileHeaderProps) {
  return (
    <header className={styles.root}>
      <span className={styles.avatar} data-blurred={blurred || undefined}>
        {avatar ? (
          <Image
            alt=""
            className={styles.picture}
            height={64}
            src={avatar}
            unoptimized
            width={64}
          />
        ) : (
          <Icon name="you-filled" size={40} />
        )}
      </span>
      <div className={styles.info}>
        <h1 className={styles.name}>{name}</h1>
        <p className={styles.handle}>
          <span>u/{name}</span>
          {nsfw ? (
            <>
              <span className="visually-hidden">, </span>
              <span className={styles.nsfw}>
                <Icon name="nsfw" size={12} />
                NSFW
              </span>
            </>
          ) : null}
        </p>
        {note ? <p className={styles.note}>{note}</p> : null}
      </div>
    </header>
  )
}

/**
 * The header's placeholder, the same size as a header: a circle and two bars, with one busy label
 * for assistive technology.
 *
 * @summary a loading placeholder for the profile header
 */
export function ProfileHeaderSkeleton() {
  return (
    <div aria-busy="true" className={styles.root}>
      <span className="visually-hidden">Loading profile…</span>
      <span aria-hidden="true" className={`${styles.shape} ${styles.avatar}`} />
      <div aria-hidden="true" className={styles.info}>
        <span className={`${styles.shape} ${styles.skeletonName}`} />
        <span className={`${styles.shape} ${styles.skeletonHandle}`} />
      </div>
    </div>
  )
}
