import type { ReactNode } from 'react'

import { Icon } from '@/components/design/ui/icon'

import styles from './profile-about.module.css'

interface ProfileAboutProps {
  /** The account name without the `u/` prefix. */
  name: string
  /** The Follow button, or nothing on your own profile. */
  follow?: ReactNode
  /** The karma, already formatted, such as `12.4K`. Leave it out when it isn't known. */
  karma?: string
  /** What the karma is made of, such as `3,100 post karma, 9,300 comment karma`. Shown as a tooltip. */
  karmaDetail?: string
  /** How old the account is, already formatted, such as `4 y`. Leave it out when it isn't known. */
  redditAge?: string
  /** The cake day in full, such as `March 3, 2022`. Leave it out when it isn't known. */
  cakeDay?: string
  /** The account's bio, such as `FormattedText` or a paragraph. Leave it out when there is none. */
  bio?: ReactNode
}

/**
 * The facts about a person, as a region named "About": the name (an `h2`), the Follow slot,
 * Karma, Reddit Age, Cake day and the bio. From 768px it is a side panel, always open. Under 768px it is
 * a folded box whose row reads "About" and opens with the same facts, in a native `details`, so it
 * works without JavaScript. The facts are in the markup once. A browser without `::details-content`
 * keeps the box folded at every width, so nothing is lost.
 *
 * @summary a person's name, Follow, Karma, Reddit Age, Cake day and bio as a side panel or a folded box
 */
export function ProfileAbout({
  bio,
  cakeDay,
  follow,
  karma,
  karmaDetail,
  name,
  redditAge,
}: ProfileAboutProps) {
  const hasFacts = karma !== undefined || redditAge !== undefined || cakeDay !== undefined
  return (
    <section aria-label="About" className={styles.root}>
      <details className={styles.box}>
        <summary className={styles.summary}>
          <span>About</span>
          <span aria-hidden="true" className={styles.chevron}>
            <Icon name="chevron-down" size={24} />
          </span>
        </summary>
        <div className={styles.body}>
          <h2 className={styles.name}>{name}</h2>
          {follow ? <div className={styles.follow}>{follow}</div> : null}
          {hasFacts ? (
            <dl className={styles.facts}>
              {karma !== undefined ? (
                <div className={styles.fact}>
                  <dt className={styles.label}>Karma</dt>
                  <dd className={styles.value} title={karmaDetail}>
                    {karma}
                  </dd>
                </div>
              ) : null}
              {redditAge !== undefined ? (
                <div className={styles.fact}>
                  <dt className={styles.label}>Reddit Age</dt>
                  <dd className={styles.value}>{redditAge}</dd>
                </div>
              ) : null}
              {cakeDay !== undefined ? (
                <div className={styles.fact}>
                  <dt className={styles.label}>Cake day</dt>
                  <dd className={styles.value}>{cakeDay}</dd>
                </div>
              ) : null}
            </dl>
          ) : null}
          {bio ? <div className={styles.bio}>{bio}</div> : null}
        </div>
      </details>
    </section>
  )
}
