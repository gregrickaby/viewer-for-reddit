'use client'

import { useRef, useState, useSyncExternalStore } from 'react'

import { toast } from '@/lib/toasts'

import styles from './copy-markdown.module.css'
import { writeMarkdown } from './write-markdown'

const COPIED_MS = 2000

function subscribe() {
  return () => {}
}

/**
 * Copies a post or comment as Markdown. Safari only allows a clipboard write that
 * starts in the click, so the Server Action goes in as a promise. Without JavaScript
 * the button would do nothing, so it renders only once hydrated.
 */
export function CopyMarkdown({
  fullname,
  post,
  iconOnly = false,
}: {
  fullname: string
  post: string | null
  /** Shows only the icon, with "Copy as Markdown" as a tooltip. */
  iconOnly?: boolean
}) {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
  const [copied, setCopied] = useState(false)
  const [pending, setPending] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  if (!hydrated) return null

  async function copy() {
    clearTimeout(timer.current)
    setCopied(false)
    setPending(true)
    try {
      await writeMarkdown(fullname, post)
      setCopied(true)
      toast({ tone: 'success', message: 'Copied as Markdown' })
      timer.current = setTimeout(() => setCopied(false), COPIED_MS)
    } catch (caught) {
      toast({
        tone: 'error',
        message: caught instanceof Error ? caught.message : 'Could not copy.',
      })
    } finally {
      setPending(false)
    }
  }

  return (
    <span className={styles.root}>
      <button
        aria-label="Copy as Markdown"
        className={styles.button}
        data-copied={copied ? '' : undefined}
        disabled={pending}
        onClick={copy}
        title={iconOnly ? 'Copy as Markdown' : undefined}
        type="button"
      >
        <svg aria-hidden="true" focusable="false" height="16" viewBox="0 0 20 20" width="16">
          <path d="M2.5 15V5l3.5 4.5L9.5 5v10" />
          <path d="M14.5 5v8m-2.5-2.5l2.5 2.5 2.5-2.5" />
        </svg>
        <span className={iconOnly ? 'visually-hidden' : undefined}>Copy</span>
      </button>
    </span>
  )
}
