'use client'

import type { Route } from 'next'
import Form from 'next/form'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { Icon } from '@/components/design/ui/icon'

import styles from './comment-search.module.css'

/**
 * The pill field that searches a post's comments. It is a GET form, so it works before the app's
 * scripts load; after, the router loads the results without leaving the page. The field is
 * uncontrolled: text typed before the script loads stays. With a search on, the X is a link back
 * to all comments; with text not yet searched, it is a button that empties the field. It only
 * displays: the page owns the addresses and what a search finds.
 *
 * @summary the field that searches a post's comments
 */
export function CommentSearch({
  action,
  clearHref,
  fields,
  status = '',
  value = '',
}: {
  /** Where the form goes: the post. */
  action: string
  /** Where the X goes while a search is on: the post with every comment. */
  clearHref: string
  /** Hidden fields the search keeps, such as the sort. */
  fields?: Record<string, string>
  /** What the search found, read out to screen readers when it changes. */
  status?: string
  /** The search that is on. Empty for none. */
  value?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const searched = useRef(value)
  const [filled, setFilled] = useState(value !== '')

  // A new search, or none, replaces the text. Otherwise what is in the field stays.
  useEffect(() => {
    const field = input.current!
    if (searched.current !== value) {
      searched.current = value
      field.value = value
    }
    setFilled(field.value !== '')
  }, [value])

  return (
    <search className={styles.root}>
      <Form action={action as Route} className={styles.pill} prefetch={false} scroll={false}>
        <span aria-hidden="true" className={styles.icon}>
          <Icon name="search" size={16} />
        </span>
        <input
          aria-label="Search comments"
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          className={styles.input}
          defaultValue={value}
          enterKeyHint="search"
          maxLength={100}
          name="q"
          onInput={(event) => setFilled(event.currentTarget.value !== '')}
          placeholder="Search comments"
          ref={input}
          spellCheck={false}
          type="search"
        />
        {value ? (
          <Link className={styles.clear} href={clearHref as Route} prefetch={false} scroll={false}>
            <Icon name="close" size={16} />
            <span className="visually-hidden">Clear search</span>
          </Link>
        ) : filled ? (
          <button
            aria-label="Clear search"
            className={styles.clear}
            onClick={() => {
              input.current!.value = ''
              input.current!.focus()
              setFilled(false)
            }}
            type="button"
          >
            <Icon name="close" size={16} />
          </button>
        ) : null}
        {Object.entries(fields ?? {}).map(([name, text]) => (
          <input key={name} name={name} type="hidden" value={text} />
        ))}
      </Form>
      <span className="visually-hidden" role="status">
        {status}
      </span>
    </search>
  )
}
