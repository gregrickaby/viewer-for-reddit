'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import { suggestCommunities } from '@/app/actions/search'
import { SearchBox, type SearchSuggestion } from '@/components/design/search/search-box'
import { parseText, pick, SEARCH_TABS } from '@/lib/url-state'

const DELAY = 300

/**
 * The site's search box with communities under it. On the results page it shows the query and
 * keeps the tab, so searching again stays where you were; elsewhere it is empty. It asks the server once the typing
 * pauses, one ask at a time: text typed while an ask is out waits, and only the newest is sent
 * when it settles. The last list stays while a newer answer is on its way; when an ask for the
 * newest text fails the list goes back to "no answer", so typing and searching always work.
 */
export function SiteSearch() {
  const searching = usePathname() === '/search'
  const params = useSearchParams()
  const q = searching ? parseText(params?.get('q') ?? undefined) : ''
  const tab = searching ? pick(SEARCH_TABS, params?.get('tab') ?? undefined) : 'all'
  const [suggestions, setSuggestions] = useState<SearchSuggestion[] | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const newest = useRef('')
  const answered = useRef<string | null>(null)
  const asking = useRef<string | null>(null)
  const waiting = useRef<string | null>(null)
  const mounted = useRef(false)
  /** The reader's session ended: there is nothing to suggest, so nothing more is asked. */
  const ended = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      clearTimeout(timer.current)
      waiting.current = null
    }
  }, [])

  function settle(text: string, data: SearchSuggestion[] | null) {
    asking.current = null
    if (!mounted.current) return
    if (newest.current === text) {
      if (data) answered.current = text
      setSuggestions(data)
    }
    const next = waiting.current
    waiting.current = null
    if (next !== null && next === newest.current && next !== answered.current) ask(next)
  }

  function ask(text: string) {
    asking.current = text
    suggestCommunities(text).then(
      (result) => {
        if (!result.ok && result.error.code === 'SIGNED_OUT') {
          ended.current = true
          waiting.current = null
          setSuggestions(null)
        }
        settle(text, result.ok ? result.data : null)
      },
      () => settle(text, null),
    )
  }

  function change(value: string) {
    const text = value.trim()
    newest.current = text
    clearTimeout(timer.current)
    if (text === '' || ended.current) {
      answered.current = null
      waiting.current = null
      setSuggestions(null)
      return
    }
    if (text === answered.current || text === asking.current) return
    timer.current = setTimeout(() => {
      if (asking.current === null) ask(text)
      else waiting.current = text
    }, DELAY)
  }

  return (
    <SearchBox
      action="/search"
      defaultValue={q}
      // A new search from elsewhere replaces what was typed.
      key={q}
      onQueryChange={change}
      suggestions={suggestions}
    >
      {tab === 'all' ? null : <input name="tab" type="hidden" value={tab} />}
    </SearchBox>
  )
}
