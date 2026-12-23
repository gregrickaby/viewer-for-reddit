'use client'

import type { Route } from 'next'
import Form from 'next/form'
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'

import { Logo } from '@/components/brand/logo'
import { Avatar } from '@/components/design/people/avatar'
import {
  rowId,
  SEARCH_ROW,
  SearchSuggestions,
  type SearchSuggestion,
} from '@/components/design/search/search-suggestions'
import { Icon } from '@/components/design/ui/icon'
import { blurOnCoarsePointer } from '@/lib/browser/blur-on-coarse-pointer'

import styles from './search-box.module.css'

export type { SearchSuggestion }

/** The community a search is limited to. */
interface SearchScope {
  /** The community name without the `r/` prefix. */
  name: string
  /** The community's picture. Without one, Reddit's round "r/" icon shows. */
  icon?: string | null
  /** Blurs the picture. */
  blurred?: boolean
}

/** A modified click belongs to the browser, such as opening a link in a new tab. */
function isModified(event: MouseEvent) {
  return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
}

/** The form's own fields, as strings, in the order a GET form sends them. */
function entriesOf(data: FormData) {
  return [...data].filter((entry): entry is [string, string] => typeof entry[1] === 'string')
}

/** What a GET form does with its action: its query is replaced by the fields, its fragment stays. */
function addressOf(action: string, entries: [string, string][]) {
  const [rest = '', ...hash] = action.split('#')
  const base = rest.split('?')[0]
  return `${base}?${new URLSearchParams(entries)}${hash.length ? `#${hash.join('#')}` : ''}`
}

function countText(count: number) {
  if (count === 0) return 'No communities'
  return count === 1 ? '1 community' : `${count} communities`
}

/**
 * A gray pill search field with a Clear button. It searches inside the app through the router,
 * and is a plain GET form without script. The field is uncontrolled: text typed before the script
 * loads stays, and the browser restores it on Back. Clear shows through CSS while the field has
 * text, and not at all without script. It only displays: the page owns the address and what a
 * search does with the text.
 *
 * With `suggestions` it is a combobox: a list under the field with a "Search for" row and the
 * communities the page passes, from 768px an overlay that never pushes the page down. Focus stays
 * in the field; the arrow keys mark a row, Enter opens it, and Escape closes the list, then clears
 * the text. The component never fetches: the page listens to `onQueryChange`, and swaps the array
 * when its answer arrives. Until then the last list stays.
 *
 * With `scope` a chip names the community the search is limited to, and the field reads "Search
 * in r/<name>". The chip is a button that removes it, and so is Backspace in an empty field. The
 * page owns the scope: it sets `action` to match, and takes `scope` away in `onRemoveScope`.
 *
 * @summary a pill search field with a Clear button and a list of suggestions
 */
export function SearchBox({
  action,
  children,
  defaultOpen = false,
  defaultValue,
  name = 'q',
  onQueryChange,
  onRemoveScope,
  placeholder = 'Search Reddit',
  scope,
  suggestions,
}: {
  /** Where the form goes on submit. */
  action: string
  /** Hidden fields for the form. */
  children?: ReactNode
  /**
   * Starts open, for a page that shows the list at once. Needs a `defaultValue`. The server-rendered
   * "Search for" row has no hidden fields in its address until the script loads.
   */
  defaultOpen?: boolean
  /** The text the field starts with. */
  defaultValue?: string
  /** The field's name in the query string. */
  name?: string
  /** Runs with the current text each time it changes, including when Clear empties it. */
  onQueryChange?: (text: string) => void
  /** Runs when the reader removes the scope, from the chip or with Backspace. */
  onRemoveScope?: () => void
  /**
   * Shown while the field is empty, and the field's accessible name. With `scope` it is "Search in
   * r/<name>" instead.
   */
  placeholder?: string
  /** The community the search is limited to, shown as a chip at the start of the field. */
  scope?: SearchScope | null
  /**
   * The communities under the field. Left out, there is no list. Given, even empty, the field is a
   * combobox, and the first row is always "Search for" what was typed. `null` means the page has no
   * answer yet: the same combobox and "Search for" row, with a silent status. `[]` means the answer
   * was no communities, and the status says so.
   */
  suggestions?: SearchSuggestion[] | null
}) {
  const root = useRef<HTMLElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const reported = useRef(defaultValue ?? '')
  const resetTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const listId = useId()
  const [text, setText] = useState(defaultValue ?? '')
  const [entries, setEntries] = useState<[string, string][]>([[name, defaultValue ?? '']])
  const [open, setOpen] = useState(defaultOpen)
  const [marked, setMarked] = useState<string | null>(null)
  const [seen, setSeen] = useState('')

  // A results page starts with text and a closed list, and keeps the plain icon. An empty field or
  // a list that starts open (someone is typing) shows the logo. Typing never swaps it.
  // A scoped box has the magnifier beside its chip, as reddit.com does.
  const logo = !scope && (defaultOpen || !defaultValue)
  const label = scope ? `Search in r/${scope.name}` : placeholder
  const hasList = suggestions !== undefined
  const list = suggestions ?? []
  const shown = hasList && open && text !== ''
  const keys = [SEARCH_ROW, ...list.map((suggestion) => suggestion.href)]
  const markedIndex = marked === null ? -1 : keys.indexOf(marked)

  // New suggestions keep the mark only on a community that is still listed.
  const signature = keys.join('\n')
  if (signature !== seen) {
    setSeen(signature)
    if (marked !== null && !(marked !== SEARCH_ROW && keys.includes(marked))) setMarked(null)
  }

  /** Reads the field and the form into state, which only the list and its address use. */
  function sync() {
    if (!input.current || !form.current) return
    setText(input.current.value)
    const next = entriesOf(new FormData(form.current))
    setEntries((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next))
  }

  function close() {
    setOpen(false)
    setMarked(null)
  }

  function submit() {
    close()
    blurOnCoarsePointer(input.current)
  }

  // Text typed before the script loaded, or restored on Back, is in the field already. A hidden
  // field or the name changing leaves the address stale until the form is read again.
  useEffect(sync, [children, name])

  useEffect(() => () => clearTimeout(resetTimer.current), [])

  /** Tells the page the text changed, and remembers what the page last heard. */
  function report(text: string) {
    reported.current = text
    onQueryChange?.(text)
  }

  useEffect(() => {
    reported.current = input.current?.value ?? ''
  }, [])

  // The values change after the reset event, so they are read a tick later.
  function afterReset() {
    sync()
    close()
    const now = input.current?.value ?? ''
    if (now !== reported.current) report(now)
  }

  useEffect(() => {
    if (!shown) return
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) {
        setOpen(false)
        setMarked(null)
      }
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [shown])

  useEffect(() => {
    if (shown && markedIndex >= 0) {
      document.getElementById(rowId(listId, markedIndex))?.scrollIntoView({ block: 'nearest' })
    }
  }, [shown, markedIndex, listId])

  function clear() {
    if (!input.current) return
    input.current.value = ''
    input.current.focus()
    sync()
    close()
    report('')
  }

  function removeScope() {
    input.current?.focus()
    onRemoveScope?.()
  }

  function search(event: MouseEvent<HTMLAnchorElement>) {
    if (isModified(event)) return
    event.preventDefault()
    close()
    form.current?.requestSubmit()
  }

  function choose(event: MouseEvent<HTMLAnchorElement>) {
    if (!isModified(event)) close()
  }

  function move(step: 1 | -1) {
    const last = keys.length - 1
    let next = markedIndex + step
    if (next > last) next = -1
    if (next < -1) next = last
    setMarked(keys[next] ?? null)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Safari's last keydown of a composition has no isComposing, only keyCode 229.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    const current = event.currentTarget.value
    if (event.key === 'Backspace' && current === '' && scope) removeScope()
    if (!hasList) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (current === '') return
      event.preventDefault()
      sync()
      if (!shown) setOpen(true)
      else move(event.key === 'ArrowDown' ? 1 : -1)
    } else if (event.key === 'Enter') {
      if (shown && markedIndex >= 0) {
        event.preventDefault()
        document.getElementById(rowId(listId, markedIndex))?.click()
      }
    } else if (event.key === 'Escape') {
      if (shown) {
        event.preventDefault()
        close()
      } else if (current !== '') {
        event.preventDefault()
        event.currentTarget.value = ''
        sync()
        report('')
      }
    } else if (event.key === 'Tab') {
      close()
    }
  }

  const searchHref = addressOf(action, entries)

  return (
    <search
      className={styles.root}
      data-open={shown ? '' : undefined}
      onBlur={(event) => {
        if (!root.current?.contains(event.relatedTarget as Node | null)) close()
      }}
      ref={root}
    >
      <Form
        action={action as Route}
        className={scope ? `${styles.pill} ${styles.scoped}` : styles.pill}
        onReset={() => {
          clearTimeout(resetTimer.current)
          resetTimer.current = setTimeout(afterReset)
        }}
        onSubmit={submit}
        ref={form}
      >
        {logo ? (
          <span aria-hidden="true" className={styles.logo}>
            <Logo size={32} />
          </span>
        ) : (
          <span aria-hidden="true" className={styles.icon}>
            <Icon name="search" size={16} />
          </span>
        )}
        {scope ? (
          <button
            aria-label={`Remove r/${scope.name} filter and expand search to all of Reddit`}
            className={styles.chip}
            onClick={removeScope}
            type="button"
          >
            {scope.icon ? (
              <Avatar blurred={scope.blurred} size={16} src={scope.icon} />
            ) : (
              <Icon name="community-fill" size={16} />
            )}
            <span className={styles.chipName}>r/{scope.name}</span>
            <Icon name="close" size={12} />
          </button>
        ) : null}
        <input
          aria-activedescendant={shown && markedIndex >= 0 ? rowId(listId, markedIndex) : undefined}
          aria-autocomplete={hasList ? 'list' : undefined}
          aria-controls={hasList ? listId : undefined}
          aria-expanded={hasList ? shown : undefined}
          aria-label={label}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          className={[styles.input, logo && styles.inputLogo, scope && styles.inputScoped]
            .filter(Boolean)
            .join(' ')}
          defaultValue={defaultValue}
          enterKeyHint="search"
          name={name}
          onClick={() => {
            if (!hasList) return
            sync()
            setOpen(true)
          }}
          onInput={(event) => {
            const value = event.currentTarget.value
            report(value)
            sync()
            setMarked(null)
            setOpen(value !== '')
          }}
          onKeyDown={onKeyDown}
          placeholder={label}
          ref={input}
          role={hasList ? 'combobox' : undefined}
          spellCheck={false}
          type="search"
        />
        <button aria-label="Clear search" className={styles.clear} onClick={clear} type="button">
          <Icon name="close" size={16} />
        </button>
        {children}
      </Form>
      {shown ? (
        <div className={styles.sheet}>
          <SearchSuggestions
            id={listId}
            markedKey={keys[markedIndex] ?? null}
            onChoose={choose}
            onSearch={search}
            searchHref={searchHref}
            suggestions={list}
            text={text}
          />
        </div>
      ) : null}
      {hasList ? (
        <div className={styles.status} role="status">
          {shown && suggestions ? countText(suggestions.length) : ''}
        </div>
      ) : null}
    </search>
  )
}
