'use client'

import { useRef, useState, useSyncExternalStore } from 'react'

import { copyMarkdown } from '@/app/actions/things'

import styles from './copy-markdown.module.css'

const STATUS_MS = 2000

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
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  if (!hydrated) return null

  async function copy() {
    clearTimeout(timer.current)
    setStatus('')
    setError('')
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
      setStatus('Copied')
      timer.current = setTimeout(() => setStatus(''), STATUS_MS)
    } catch (caught) {
      setError(caught instanceof ActionError ? caught.message : 'Could not copy.')
    } finally {
      setPending(false)
    }
  }

  return (
    <span className={styles.root}>
      <button
        aria-label="Copy as Markdown"
        className={styles.button}
        data-copied={status === 'Copied' ? '' : undefined}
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
      <span className="visually-hidden" role="status">
        {status}
      </span>
      {error ? (
        <span className={styles.error} role="alert">
          {error}
        </span>
      ) : null}
    </span>
  )
}
