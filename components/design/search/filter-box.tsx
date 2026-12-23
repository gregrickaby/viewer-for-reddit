'use client'

import type { Route } from 'next'
import Form from 'next/form'
import Link from 'next/link'
import { useEffect, useRef } from 'react'

import { Icon } from '@/components/design/ui/icon'
import { blurOnCoarsePointer } from '@/lib/browser/blur-on-coarse-pointer'

import styles from './filter-box.module.css'

interface FilterBoxProps {
  /** Where the form goes on submit. */
  action?: string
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
  /**
   * Makes the box filter in the browser: there is no form, `value` is the field's text, typing
   * and Escape report here, and "Clear filter" is a button.
   */
  onValueChange?: (value: string) => void
}

/**
 * A bordered 8px box with a search icon, for filtering a list on the page. It filters inside the
 * app through the router, and without script it is a plain GET form in a `search` landmark, so
 * Enter submits it, unless `onValueChange` takes the text instead. The caller owns what the text
 * filters.
 *
 * @summary a bordered filter field with a search icon and a Clear filter link
 */
export function FilterBox({
  action,
  clearHref,
  fields,
  label,
  name = 'q',
  onValueChange,
  placeholder,
  value,
}: FilterBoxProps) {
  const field = useRef<HTMLInputElement>(null)
  const sent = useRef<string | null>(null)
  const last = useRef(value ?? '')

  // The field is uncontrolled, so a changed value sets its text, unless it is the text just sent:
  // the reader may have typed more by then, and that stays. An effect also runs on load and when
  // a hidden page shows again, so the value is compared with the last one.
  useEffect(() => {
    const text = value ?? ''
    if (text === last.current) return
    last.current = text
    if (!onValueChange && field.current && text !== sent.current) field.current.value = text
    sent.current = null
  }, [value, onValueChange])

  function submit() {
    if (field.current) sent.current = field.current.value.trim()
    blurOnCoarsePointer(field.current)
  }

  let clear = null
  if (value && onValueChange) {
    clear = (
      <button
        aria-label="Clear filter"
        className={styles.clear}
        onClick={(event) => {
          event.currentTarget.parentElement?.querySelector('input')?.focus()
          onValueChange('')
        }}
        type="button"
      >
        <Icon name="close" size={20} />
      </button>
    )
  } else if (value && clearHref) {
    clear = (
      <Link className={styles.clear} href={clearHref as Route}>
        <Icon name="close" size={20} />
        <span className="visually-hidden">Clear filter</span>
      </Link>
    )
  }
  const box = (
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
        enterKeyHint="search"
        name={onValueChange ? undefined : name}
        placeholder={placeholder}
        ref={field}
        spellCheck={false}
        type="search"
        {...(onValueChange
          ? {
              onChange: (event) => onValueChange(event.target.value),
              // With text, Escape clears it and goes no further, so a panel around the box stays.
              onKeyDown: (event) => {
                if (event.key !== 'Escape' || !value || event.nativeEvent.isComposing) return
                event.preventDefault()
                onValueChange('')
              },
              value: value ?? '',
            }
          : { defaultValue: value })}
      />
      {clear}
    </label>
  )

  if (onValueChange) return <search className={`${styles.root} ${styles.live}`}>{box}</search>

  return (
    <search className={styles.root}>
      <Form action={(action ?? '') as Route} onSubmit={submit}>
        {Object.entries(fields ?? {}).map(([key, text]) => (
          <input key={key} name={key} type="hidden" value={text} />
        ))}
        {box}
      </Form>
    </search>
  )
}
