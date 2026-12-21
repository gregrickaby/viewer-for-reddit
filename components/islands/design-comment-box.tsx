'use client'

import { useOptimistic, useRef, type FormEvent } from 'react'

import { postComment } from '@/app/actions/comments'
import { CommentBox } from '@/components/design/comment-box'

import styles from './comment-composer.module.css'
import { COMMENT_MAX_CHARS, placeholderFor } from './composer-copy'
import { useThreadMe } from './thread-me'
import { useEnhancedForm } from './use-enhanced-form'

interface PendingComment {
  key: string
  text: string
}

/**
 * The comment box on a post. The text clears at once and a faded pending comment shows until the
 * refreshed thread brings the real one; on failure the draft comes back with Reddit's reason.
 * Without JavaScript the form posts to the Server Action.
 */
export function DesignCommentBox({
  parent,
  me,
  label,
}: {
  parent: string
  me: string
  label: string
}) {
  const threadMe = useThreadMe()
  const author = me || threadMe
  const formRef = useRef<HTMLFormElement | null>(null)
  const draft = useRef('')
  const [pending, addPending] = useOptimistic<PendingComment[], PendingComment>(
    [],
    (list, item) => [...list, item],
  )

  const { formProps, error } = useEnhancedForm(postComment, {
    inlineError: true,
    optimistic: (formData) => {
      draft.current = String(formData.get('text') ?? '')
      addPending({ key: `${Date.now()}`, text: draft.current.trim() })
      formRef.current?.reset()
    },
    settled: (result) => {
      const field = formRef.current?.elements.namedItem('text')
      if (result.ok) {
        // The real comment arrives with the refreshed thread; a reply box closes itself.
        if (parent.startsWith('t1_')) formRef.current?.closest('details')?.removeAttribute('open')
      } else if (field instanceof HTMLTextAreaElement) field.value = draft.current
    },
  })

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    formRef.current = event.currentTarget
    formProps.onSubmit(event)
  }

  return (
    <div className={styles.root}>
      <CommentBox
        action={formProps.action}
        error={error ?? undefined}
        fields={<input name="parent" type="hidden" value={parent} />}
        id={`text-${parent}`}
        label={label}
        maxLength={COMMENT_MAX_CHARS}
        onSubmit={onSubmit}
        placeholder={placeholderFor(parent)}
        submitLabel={label}
      />
      {pending.length > 0 ? (
        <ol aria-live="polite" className={styles.pendingList} role="list">
          {pending.map((comment) => (
            <li className={styles.pending} key={comment.key}>
              <p className={styles.pendingMeta}>u/{author} · sending…</p>
              <p className={styles.pendingText}>{comment.text}</p>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  )
}
