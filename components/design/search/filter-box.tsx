import type { Route } from 'next'
import Link from 'next/link'

import { Icon } from '@/components/design/ui/icon'

import styles from './filter-box.module.css'

interface FilterBoxProps {
  /** Where the form goes on submit. */
  action: string
  /** The field's accessible name. */
  label: string
  /** Shown while the field is empty. */
  placeholder: string
  /** The field's name in the query string. */
  name?: string
  /** The current filter text. With text, a "Clear filter" link shows at the right. */
  value?: string
  /** Hidden fields the form keeps, such as the tab. */
  fields?: Record<string, string>
  /** Where "Clear filter" goes, usually the page without the filter. */
  clearHref?: string
}

/**
 * A bordered 8px box with a search icon, for filtering a list on the page. It is a plain GET form
 * in a `search` landmark, so Enter submits it without script. The page owns the address and what
 * the text filters.
 *
 * @summary a bordered filter field with a search icon and a Clear filter link
 */
export function FilterBox({
  action,
  clearHref,
  fields,
  label,
  name = 'q',
  placeholder,
  value,
}: FilterBoxProps) {
  return (
    <search className={styles.root}>
      <form action={action} method="get">
        {Object.entries(fields ?? {}).map(([key, text]) => (
          <input key={key} name={key} type="hidden" value={text} />
        ))}
        <label className={styles.box}>
          <span aria-hidden="true" className={styles.icon}>
            <Icon name="search" size={16} />
          </span>
          <input
            aria-label={label}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            className={styles.input}
            defaultValue={value}
            enterKeyHint="search"
            name={name}
            placeholder={placeholder}
            spellCheck={false}
            type="search"
          />
          {value && clearHref ? (
            <Link className={styles.clear} href={clearHref as Route}>
              <Icon name="close" size={20} />
              <span className="visually-hidden">Clear filter</span>
            </Link>
          ) : null}
        </label>
      </form>
    </search>
  )
}
