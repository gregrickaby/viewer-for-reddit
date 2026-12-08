'use client'

import { useRef, useState, useSyncExternalStore } from 'react'

import { copyMarkdown } from '@/app/actions/things'
import { toast } from '@/lib/toasts'

import styles from './copy-markdown.module.css'

const COPIED_MS = 2000

/** The action's own message, worth showing as is. */
class ActionError extends Error {}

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
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        throw new Error('Could not copy.')
      }
      const blob = copyMarkdown(fullname, post).then((result) => {
        if (!result.ok) throw new ActionError(result.error.message)
        return new Blob([result.data.markdown], { type: 'text/plain' })
      })
      // The write can refuse before it reads the blob; the action's failure then has no reader.
      blob.catch(() => {})
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })])
      setCopied(true)
      toast({ tone: 'success', message: 'Copied as Markdown' })
      timer.current = setTimeout(() => setCopied(false), COPIED_MS)
    } catch (caught) {
      toast({
        tone: 'error',
        message: caught instanceof ActionError ? caught.message : 'Could not copy.',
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
