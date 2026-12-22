import { useId, type ReactNode } from 'react'

import styles from './settings-section.module.css'

interface SettingsSectionProps {
  /** The section's name, shown as its heading. */
  title: string
  /** For a link that jumps to the section, which then stops below the sticky header. */
  id?: string
  /**
   * The section's rows: a `ThemeChoice`, or a `Switch` in its own form. A switch row is at least
   * 48px high.
   */
  children: ReactNode
}

/**
 * A group of settings on the Settings page: an `h2` over its rows, straight on the page with no
 * card and no divider. The section is a landmark named by its heading. It lays rows out one under
 * the other and lifts each `Switch` to 48px; the switches draw their own label and description.
 *
 * @summary a titled group of setting rows
 */
export function SettingsSection({ children, id, title }: SettingsSectionProps) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className={styles.section} id={id}>
      <h2 className={styles.title} id={headingId}>
        {title}
      </h2>
      <div className={styles.rows}>{children}</div>
    </section>
  )
}
