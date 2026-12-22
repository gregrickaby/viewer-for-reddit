import type { Route } from 'next'
import Link from 'next/link'
import type { MouseEvent } from 'react'

import { Avatar } from '@/components/design/people/avatar'
import { Icon } from '@/components/design/ui/icon'

import styles from './search-suggestions.module.css'

export interface SearchSuggestion {
  /** Where the row goes, usually `/r/<name>`. */
  href: string
  /** The community name without the `r/` prefix. */
  name: string
  /** The community's picture. Without one, Reddit's round "r/" icon shows. */
  src?: string | null
  /** Blurs the picture. */
  blurred?: boolean
  /** The community's own color for the "r/" icon. The text color when empty. */
  color?: string | null
  /** A second line, such as "105K members". */
  detail?: string | null
  /** Adds the NSFW mark after the name. */
  nsfw?: boolean
  /** Adds the Quarantined mark after the name. */
  quarantined?: boolean
}

/** The key of the first row, "Search for", in `markedKey`. */
export const SEARCH_ROW = 'search'

/** The id of the row at `index`, for `aria-activedescendant`. */
export function rowId(listId: string, index: number) {
  return `${listId}-${index}`
}

/**
 * The rows under a search box: a "Search for" row, then the communities. Each row is the link
 * itself, an option of a listbox, so the field keeps focus and no link sits inside an option.
 * Pressing a row doesn't take focus from the field.
 *
 * @summary the listbox of a search box's suggestions
 */
export function SearchSuggestions({
  id,
  markedKey,
  onChoose,
  onSearch,
  searchHref,
  suggestions,
  text,
}: {
  /** The listbox's id, which the field's `aria-controls` names. */
  id: string
  /** The key of the marked row: `SEARCH_ROW` or a suggestion's `href`. */
  markedKey: string | null
  /** Runs when a community row is chosen. */
  onChoose: (event: MouseEvent<HTMLAnchorElement>) => void
  /** Runs when the "Search for" row is clicked. */
  onSearch: (event: MouseEvent<HTMLAnchorElement>) => void
  /** The real address of the "Search for" row. */
  searchHref: string
  suggestions: SearchSuggestion[]
  /** What was typed. */
  text: string
}) {
  return (
    <div
      aria-label="Search suggestions"
      className={styles.list}
      id={id}
      onMouseDown={(event) => event.preventDefault()}
      role="listbox"
      tabIndex={-1}
    >
      <Link
        aria-selected={markedKey === SEARCH_ROW}
        className={`${styles.row} ${styles.search}`}
        href={searchHref as Route}
        id={rowId(id, 0)}
        onClick={onSearch}
        prefetch={false}
        role="option"
        tabIndex={-1}
      >
        <span className={styles.lead}>
          <Icon name="search" size={16} />
        </span>
        <span className={styles.text}>
          <span className={styles.first}>Search for &quot;{text}&quot;</span>
        </span>
      </Link>
      {suggestions.map((suggestion, index) => (
        <Link
          aria-selected={markedKey === suggestion.href}
          className={styles.row}
          href={suggestion.href as Route}
          id={rowId(id, index + 1)}
          key={suggestion.href}
          onClick={onChoose}
          prefetch={false}
          role="option"
          tabIndex={-1}
        >
          <span className={styles.lead}>
            {suggestion.src ? (
              <Avatar blurred={suggestion.blurred} size={24} src={suggestion.src} />
            ) : (
              <span
                className={styles.icon}
                style={suggestion.color ? { color: suggestion.color } : undefined}
              >
                <Icon name="community-fill" size={24} />
              </span>
            )}
          </span>
          <span className={styles.text}>
            <span className={styles.name}>
              <span className={styles.first}>r/{suggestion.name}</span>
              {suggestion.nsfw ? (
                <span className={`${styles.mark} ${styles.nsfw}`}>
                  <Icon name="nsfw" size={12} />
                  <span>NSFW</span>
                </span>
              ) : null}
              {suggestion.quarantined ? (
                <span className={`${styles.mark} ${styles.quarantined}`}>
                  <span>Quarantined</span>
                </span>
              ) : null}
            </span>
            {suggestion.detail ? <span className={styles.detail}>{suggestion.detail}</span> : null}
          </span>
        </Link>
      ))}
    </div>
  )
}
