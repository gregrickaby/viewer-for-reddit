'use client'

import { useSyncExternalStore } from 'react'

import { RedditHtml } from '@/components/reddit-html'
import { createListeners } from '@/lib/browser/listeners'
import type { SafeHtml } from '@/lib/view-models'

interface SavedText {
  /** The text that was on screen when the edit was saved. */
  over: SafeHtml
  html: SafeHtml
}

/** By comment fullname, outside React, so every copy of a comment on the page reads it. */
const saved = new Map<string, SavedText>()
const listeners = createListeners()

/** Shows `html`, which Reddit returned for an edit, for as long as the page still reads `over`. */
export function saveCommentText(thing: string, over: SafeHtml, html: SafeHtml) {
  saved.set(thing, { over, html })
  listeners.notify()
}

/**
 * A comment's text. Reddit's listings lag an edit, so right after one the re-rendered page can
 * still carry the old text: the saved text stands in until the page reads something else.
 */
export function CommentText({ thing, html }: { thing: string; html: SafeHtml }) {
  const edit = useSyncExternalStore(
    listeners.subscribe,
    () => saved.get(thing),
    () => undefined,
  )
  return <RedditHtml html={edit?.over === html ? edit.html : html} translatable />
}
