'use client'

import type { Route } from 'next'
import Link from 'next/link'
import { useEffect, useRef, type ReactNode } from 'react'

import { matchText, plural } from '@/lib/format'

import styles from './comment-search-results.module.css'

/** The name the matched words are registered under, styled in `app/styles/base.css`. */
const HIGHLIGHT = 'comment-match'

/** Every place a word of `query` shows in the comment text under `root`, spoilers left alone. */
function rangesOf(root: Element, query: string): Range[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const ranges: Range[] = []
  for (const body of root.querySelectorAll('[data-reddit-html]')) {
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement?.closest('[data-spoiler]')) continue
      const text = node.textContent!.toLowerCase()
      // A few letters change length in lower case, which would move every offset after them.
      if (text.length !== node.textContent!.length) continue
      for (const word of words) {
        for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + word.length)) {
          const range = new Range()
          range.setStart(node, at)
          range.setEnd(node, at + word.length)
          ranges.push(range)
        }
      }
    }
  }
  return ranges
}

/**
 * The comments a search found, under a line that says how many and how many were searched, with a
 * link back to all of them. The matched words are marked with the CSS Custom Highlight API, which
 * leaves the comment's HTML as it is; a browser without it shows plain text. It only displays: the
 * page does the matching and passes the matches.
 *
 * @summary the results of a comment search
 */
export function CommentSearchResults({
  children,
  clearHref,
  count,
  query,
  searched,
}: {
  /** The matches, each in a `CommentMatch`, in a `CommentThread`. */
  children?: ReactNode
  /** Where "Show all comments" goes. */
  clearHref: string
  /** How many comments matched. */
  count: number
  /** What was searched for. */
  query: string
  /** How many comments were searched. */
  searched: number
}) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (typeof Highlight === 'undefined' || !CSS.highlights) return
    const highlight = CSS.highlights.get(HIGHLIGHT) ?? new Highlight()
    CSS.highlights.set(HIGHLIGHT, highlight)
    const ranges = rangesOf(root.current!, query)
    for (const range of ranges) highlight.add(range)
    return () => {
      for (const range of ranges) highlight.delete(range)
    }
  }, [children, query])

  return (
    <div className={styles.results} ref={root}>
      <div className={styles.summary}>
        <p>
          {`${matchText(query, count)} Searched the ${plural(searched, 'comment')} loaded here.`}
        </p>
        <p>Clear the search to see more replies, live comments and Summarize.</p>
        <Link className={styles.all} href={clearHref as Route} prefetch={false} scroll={false}>
          Show all comments
        </Link>
      </div>
      {children}
    </div>
  )
}

/**
 * One search result: the comment, then a link to where it sits in its thread.
 *
 * @summary a matching comment with a link to its thread
 */
export function CommentMatch({ children, href }: { children: ReactNode; href: string }) {
  return (
    <>
      {children}
      <Link className={styles.context} href={href as Route} prefetch={false}>
        View in thread
      </Link>
    </>
  )
}
