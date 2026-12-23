'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { suggestCommunities } from '@/app/actions/search'
import { SearchBox, type SearchSuggestion } from '@/components/design/search/search-box'
import { usePagePath } from '@/components/islands/hooks/use-page-path'
import { useCommunityIcons } from '@/lib/browser/community-icons'
import { communityPlace } from '@/lib/community-scope'
import { parseText, searchTab } from '@/lib/url-state'

import styles from './site-search.module.css'

const DELAY = 300

/**
 * The site's search box with communities under it. On the results page it shows the query and
 * keeps the tab, so searching again stays where you were; elsewhere it is empty. It asks the server once the typing
 * pauses, one ask at a time: text typed while an ask is out waits, and only the newest is sent
 * when it settles. The last list stays while a newer answer is on its way; when an ask for the
 * newest text fails the list goes back to "no answer", so typing and searching always work.
 *
 * In a community the box searches that community, with a chip that removes the limit until the
 * address changes. The chip's picture comes from the sidebar's list, so a community that isn't
 * in it has the generic icon.
 */
export function SiteSearch({ blurNsfw = false }: { blurNsfw?: boolean }) {
  const pathname = usePagePath()
  const place = communityPlace(pathname)
  const everywhere = pathname === '/search'
  const searching = everywhere || place?.searching === true
  const params = useSearchParams()
  const q = searching ? parseText(params?.get('q') ?? undefined) : ''
  const tab = everywhere
    ? searchTab(params?.get('tab'), params?.get('after') ?? params?.get('before'))
    : 'all'
  const [removedAt, setRemovedAt] = useState<string | null>(null)
  // Another address, Back included, is a fresh page: the chip is there again.
  if (removedAt !== null && removedAt !== pathname) setRemovedAt(null)
  const name = place && removedAt !== pathname ? place.name : null
  const joined = useCommunityIcons()
  const known = name
    ? joined.find((community) => community.name.toLowerCase() === name.toLowerCase())
    : undefined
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

  const root = useRef<HTMLDivElement>(null)
  const seenPath = useRef(pathname)
  // Choosing a suggestion leaves the field as it was: a new page away from the results starts empty.
  useEffect(() => {
    if (seenPath.current === pathname) return
    seenPath.current = pathname
    if (!searching) root.current?.querySelector('form')?.reset()
  }, [pathname, searching])

  function settle(text: string, data: SearchSuggestion[] | null) {
    asking.current = null
    if (!mounted.current) return
    if (newest.current === text) {
      // A failed ask leaves no list, so the text that had one is asked again.
      answered.current = data ? text : null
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

  /** Makes `text` the newest: nothing waits to be asked, and a list for other text goes. */
  function startOver(text: string) {
    newest.current = text
    clearTimeout(timer.current)
    waiting.current = null
    if (answered.current === text) return
    answered.current = null
    setSuggestions(null)
  }

  // A new query, Back included, fills the field again: what was typed before it is gone.
  const showQuery = useEffectEvent(startOver)
  useEffect(() => showQuery(q), [q])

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
    <div className={styles.root} onSubmit={() => startOver(newest.current)} ref={root}>
      <SearchBox
        action={name ? `/r/${name}/search` : '/search'}
        defaultValue={q}
        // A new search from elsewhere replaces what was typed.
        key={q}
        onQueryChange={change}
        onRemoveScope={() => setRemovedAt(pathname)}
        scope={name ? { name, icon: known?.icon, blurred: known?.blurred } : undefined}
        suggestions={
          suggestions && suggestions.map((row) => ({ ...row, blurred: blurNsfw && row.nsfw }))
        }
      >
        {tab === 'all' ? null : <input name="tab" type="hidden" value={tab} />}
      </SearchBox>
    </div>
  )
}
