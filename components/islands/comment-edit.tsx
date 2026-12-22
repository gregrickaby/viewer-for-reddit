'use client'

import { useRef, type FormEvent } from 'react'

import { editComment } from '@/app/actions/comments'
import { CommentBox as CommentBoxView } from '@/components/design/comments/comment-box'
import { useEnhancedForm } from '@/components/islands/hooks/use-enhanced-form'
import type { SafeHtml } from '@/lib/view-models'

import { saveCommentText } from './comment-text'
import { commentAnswered, commentSent } from './comments-waiting'
import { COMMENT_MAX_CHARS, EDIT_HINT } from './composer-copy'
import { focusFailed } from './focus-failed'
import { submitOnShortcut } from './submit-shortcut'

/** Closes the edit `<details>` and puts focus back on the comment's "..." button. */
function close(form: HTMLFormElement) {
  const details = form.closest('details')
  if (!details) return
  if (form.contains(document.activeElement)) {
    form
      .closest('article')
      ?.querySelector<HTMLButtonElement>('button[popovertarget^="comment-menu-"]')
      ?.focus()
  }
  details.open = false
}

/**
 * The box that edits your own comment, in the text's place. A failed save keeps the text and
 * says why; Cancel puts the old text back and closes the box. A save that is on its way can't
 * be called back, so Cancel and a second press wait for it. Without JavaScript the form posts
 * to the Server Action.
 */
export function CommentEdit({
  thing,
  initial,
  shown,
}: {
  thing: string
  initial: string
  /** The comment's text as the page shows it, which a save replaces. */
  shown?: SafeHtml
}) {
  const form = useRef<HTMLFormElement | null>(null)
  const saving = useRef(false)

  const { formProps, error, isPending, clearError } = useEnhancedForm(editComment, {
    inlineError: true,
    optimistic: commentSent,
    settled: (result) => {
      commentAnswered()
      saving.current = false
      const current = form.current
      if (!current) return
      if (!result.ok) {
        const details = current.closest('details')
        if (details) details.open = true
        const field = current.querySelector('textarea')
        if (field) focusFailed(field)
        return
      }
      const textarea = current.querySelector('textarea')
      // What was saved is no longer unsent text.
      if (textarea) textarea.defaultValue = textarea.value = textarea.value.trim()
      close(current)
      if (result.data && shown) saveCommentText(thing, shown, result.data.body)
    },
  })

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (saving.current) {
      event.preventDefault()
      return
    }
    saving.current = true
    form.current = event.currentTarget
    // The last failure's reason doesn't belong to this try.
    clearError()
    formProps.onSubmit(event)
  }

  function onReset(event: FormEvent<HTMLFormElement>) {
    if (saving.current) {
      event.preventDefault()
      return
    }
    clearError()
    close(event.currentTarget)
  }

  return (
    <CommentBoxView
      action={formProps.action}
      busy={isPending}
      defaultValue={initial}
      error={error ?? undefined}
      fields={<input name="thing" type="hidden" value={thing} />}
      hint={EDIT_HINT}
      id={`edit-${thing}`}
      label="Edit comment"
      maxLength={COMMENT_MAX_CHARS}
      onKeyDown={submitOnShortcut}
      onReset={onReset}
      onSubmit={onSubmit}
      placeholder=""
      submitLabel={isPending ? 'Saving…' : 'Save edit'}
    />
  )
}
