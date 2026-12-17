'use client'

import { useEffect, useRef, useState } from 'react'

import { suggestCommunities } from '@/app/actions/search'
import { SearchBox, type SearchSuggestion } from '@/components/design/search-box'

const DELAY = 300

/**
 * The redesign's search box with communities under it. It asks the server once the typing
 * pauses, one ask at a time: text typed while an ask is out waits, and only the newest is sent
 * when it settles. The last list stays while a newer answer is on its way; when an ask for the
 * newest text fails the list goes back to "no answer", so typing and searching always work.
 */
export function DesignSearch() {
  const [suggestions, setSuggestions] = useState<SearchSuggestion[] | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const newest = useRef('')
  const answered = useRef<string | null>(null)
  const asking = useRef<string | null>(null)
  const waiting = useRef<string | null>(null)
  const mounted = useRef(false)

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
      (result) => settle(text, result.ok ? result.data : null),
      () => settle(text, null),
    )
  }

  function change(value: string) {
    const text = value.trim()
    newest.current = text
    clearTimeout(timer.current)
    if (text === '') {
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

  return <SearchBox action="/search" onQueryChange={change} suggestions={suggestions} />
}
