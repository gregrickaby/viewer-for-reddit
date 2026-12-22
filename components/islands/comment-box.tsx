'use client'

import { useEffect, useOptimistic, useRef, type FormEvent } from 'react'

import { postComment } from '@/app/actions/comments'
import { CommentBox as CommentBoxView } from '@/components/design/comments/comment-box'
import { SendingComment } from '@/components/design/comments/sending-comment'
import { useEnhancedForm } from '@/components/islands/hooks/use-enhanced-form'
import { toast } from '@/lib/browser/toasts'

import styles from './comment-composer.module.css'
import { commentAnswered, commentSent } from './comments-waiting'
import { COMMENT_MAX_CHARS, placeholderFor } from './composer-copy'
import { focusFailed } from './focus-failed'
import { submitOnShortcut } from './submit-shortcut'
import { useThreadMe } from './thread-me'

const DOUBLE_PRESS_MS = 1_000

interface PendingComment {
  key: string
  text: string
}

function textOf(formData: FormData): string {
  const value = formData.get('text')
  return typeof value === 'string' ? value : ''
}

/**
 * The comment box on a post or under a comment. The text clears at once and the comment shows
 * as sending until the refreshed thread brings the real one; on failure the text comes back with
 * the reason. Without JavaScript the form posts to the Server Action.
 */
export function CommentBox({
  parent,
  me,
  label,
  draft,
}: {
  parent: string
  me: string
  label: string
  /** Text typed before this box took the server form's place. */
  draft?: string
}) {
  const threadMe = useThreadMe()
  const author = me || threadMe
  const root = useRef<HTMLDivElement>(null)
  const inFlight = useRef(0)
  /** The last text sent, and when, to tell a double press from the same words meant twice. */
  const last = useRef({ text: '', at: 0 })
  /** Text that failed sends have put back at the start of the box. */
  const restored = useRef('')
  const drafted = useRef(false)
  /** The text box sent from, which a failure can reach while the page is hidden. */
  const sentFrom = useRef<HTMLTextAreaElement>(null)
  const [pending, addPending] = useOptimistic<PendingComment[], PendingComment>(
    [],
    (list, item) => [...list, item],
  )

  const field = () => root.current?.querySelector('textarea') ?? null

  // Set as a value, not a default, so it still counts as unsent text.
  // Once: a page hidden and shown again runs effects again, over newer text.
  useEffect(() => {
    if (drafted.current) return
    drafted.current = true
    const textarea = root.current?.querySelector('textarea')
    if (textarea && draft && !textarea.value) textarea.value = draft
  }, [draft])

  const { formProps, error, clearError } = useEnhancedForm(postComment, {
    inlineError: true,
    optimistic: (formData) => {
      commentSent()
      addPending({ key: `${Date.now()}`, text: textOf(formData).trim() })
      root.current?.querySelector('form')?.reset()
    },
    settled: (result, formData) => {
      commentAnswered()
      const sent = textOf(formData)
      inFlight.current -= 1
      last.current = { text: '', at: 0 }
      // A search shows only its matches, so a new comment can be nowhere to see.
      if (result.ok && new URLSearchParams(window.location.search).has('q')) {
        toast({ tone: 'success', message: 'Posted. Clear the search to see it.' })
      }
      const textarea = sentFrom.current
      if (!textarea?.isConnected) {
        // The box is gone, so the reason has nowhere else to show.
        if (!result.ok) toast({ tone: 'error', message: result.error.message })
        return
      }
      const details = parent.startsWith('t1_')
        ? textarea.closest('article')?.querySelector<HTMLDetailsElement>('details[data-reply]')
        : null
      if (!result.ok) {
        // Failures line up in the order they were sent, ahead of anything typed since.
        const typed = textarea.value
        const before = restored.current
        const earlier = before && typed.startsWith(before) ? before : ''
        const rest = typed.slice(earlier.length).trim()
        restored.current = earlier ? `${earlier}\n\n${sent}` : sent
        textarea.value = [restored.current, rest === sent ? '' : rest].filter(Boolean).join('\n\n')
        // A closed Reply would hide the text and the reason.
        if (details) details.open = true
        focusFailed(textarea)
        return
      }
      // The real comment arrives with the refreshed thread; a reply box closes itself.
      if (!details || textarea.value.trim() || inFlight.current > 0) return
      if (root.current?.contains(document.activeElement)) details.querySelector('summary')?.focus()
      details.removeAttribute('open')
    },
  })

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const text = textOf(new FormData(event.currentTarget))
    // A double press sends once.
    if (text === last.current.text && Date.now() - last.current.at < DOUBLE_PRESS_MS) {
      event.preventDefault()
      return
    }
    last.current = { text, at: Date.now() }
    inFlight.current += 1
    sentFrom.current = field()
    restored.current = ''
    formProps.onSubmit(event)
  }

  return (
    <div className={styles.root} ref={root}>
      <CommentBoxView
        action={formProps.action}
        error={error ?? undefined}
        fields={<input name="parent" type="hidden" value={parent} />}
        id={`text-${parent}`}
        label={label}
        maxLength={COMMENT_MAX_CHARS}
        onKeyDown={submitOnShortcut}
        onReset={() => {
          restored.current = ''
          clearError()
        }}
        onSubmit={onSubmit}
        placeholder={placeholderFor(parent)}
        submitLabel={label}
      />
      {/* In the page before anything is sending, so its first item is announced. */}
      <ol aria-live="polite" className={styles.pendingList} data-sending="" role="list">
        {pending.map((comment) => (
          <li key={comment.key}>
            <SendingComment author={author} text={comment.text} />
          </li>
        ))}
      </ol>
    </div>
  )
}
