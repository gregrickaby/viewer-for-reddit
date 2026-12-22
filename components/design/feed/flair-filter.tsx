import { Flair, type FlairProps } from '@/components/design/people/author-marks'
import { ButtonLink } from '@/components/design/ui/button'

import styles from './flair-filter.module.css'

/**
 * The line over a community's feed while it shows one flair's posts: which flair, and a link
 * back to all of them.
 *
 * @summary which flair a feed shows, and the way back to all posts
 */
export function FlairFilter({
  clearHref,
  color,
  label,
}: {
  /** The community's address without the filter. */
  clearHref: string
  /** The flair's own colors. Without them the chip is the neutral gray. */
  color?: Pick<FlairProps, 'backgroundColor' | 'textColor'>
  /** The flair's text. */
  label: string
}) {
  return (
    <div className={styles.root}>
      <div className={styles.current}>
        <span>Posts with flair</span>
        <Flair
          flair={{
            backgroundColor: color?.backgroundColor ?? null,
            parts: [{ kind: 'text', text: label }],
            textColor: color?.textColor ?? 'dark',
          }}
        />
      </div>
      <ButtonLink href={clearHref} variant="secondary">
        Show all posts
      </ButtonLink>
    </div>
  )
}
