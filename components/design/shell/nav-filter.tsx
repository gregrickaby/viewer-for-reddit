'use client'

import { useRef } from 'react'

import { FilterBox } from '@/components/design/search/filter-box'

import styles from './nav-filter.module.css'

/**
 * The type-to-filter box above a sidebar section. It goes in that section's `lead`: while it has
 * text the section is held open, and clearing puts it back as it was. The caller narrows the
 * rows and words the result. It hides without JavaScript.
 *
 * @summary the type-to-filter box above a sidebar section
 */
export function NavFilter({
  announcement,
  empty,
  label,
  onValueChange,
  placeholder,
  value,
}: {
  /** Read out politely to screen readers. */
  announcement: string
  /** Shown under the box when nothing matches. */
  empty?: string
  /** The field's accessible name. */
  label: string
  /** Called with the field's new text. */
  onValueChange: (value: string) => void
  /** Shown while the field is empty. */
  placeholder: string
  /** The field's text. */
  value: string
}) {
  const root = useRef<HTMLDivElement>(null)
  const wasOpen = useRef<boolean | null>(null)

  function change(next: string) {
    const section = root.current?.nextElementSibling
    if (section instanceof HTMLDetailsElement) {
      if (next) {
        wasOpen.current ??= section.open
        section.open = true
      } else if (wasOpen.current !== null) {
        section.open = wasOpen.current
        wasOpen.current = null
      }
    }
    onValueChange(next)
  }

  return (
    <div className={styles.filter} ref={root}>
      <FilterBox label={label} onValueChange={change} placeholder={placeholder} value={value} />
      {empty ? <p className={styles.empty}>{empty}</p> : null}
      <p className="visually-hidden" role="status">
        {announcement}
      </p>
    </div>
  )
}
