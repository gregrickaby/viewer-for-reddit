import { useId, type ReactNode } from 'react'

import { communityParts } from '@/lib/format'

import styles from './posting-rules.module.css'

interface PostingRulesProps {
  /** The community name without `r/`. */
  name: string
  /** The community's one-line title. */
  title?: string
  /** Each rule's name, and its full text when it has one. */
  rules: { name: string; description?: ReactNode }[]
}

/**
 * The panel beside reddit.com's create-post form: the community and its numbered rules. A rule
 * with more to say opens in place.
 *
 * @summary a community's rules, numbered
 */
export function PostingRules({ name, rules, title }: PostingRulesProps) {
  const headingId = useId()
  return (
    <aside aria-labelledby={headingId} className={styles.panel}>
      <h2 className={styles.heading} id={headingId}>
        {communityParts(name)} rules
      </h2>
      {title ? <p className={styles.title}>{title}</p> : null}
      {rules.length > 0 ? (
        <ol className={styles.list}>
          {rules.map((rule, index) => (
            // Two rules can share a name.
            // oxlint-disable-next-line react/no-array-index-key
            <li className={styles.rule} key={index}>
              {rule.description ? (
                <details>
                  <summary>{rule.name}</summary>
                  <div className={styles.description}>{rule.description}</div>
                </details>
              ) : (
                rule.name
              )}
            </li>
          ))}
        </ol>
      ) : null}
    </aside>
  )
}
