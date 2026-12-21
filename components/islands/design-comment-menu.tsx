'use client'

import { startTransition, useOptimistic, useState, type FormEvent } from 'react'

import { deleteCommentForm } from '@/app/actions/comments'
import { setSaved } from '@/app/actions/things'
import { CommentMenu } from '@/components/design/comment-menu'
import styles from '@/components/thread/comment-tree.module.css'
import { Button } from '@/components/ui/button'
import { formAction } from '@/lib/actions/form-action'
import { toast } from '@/lib/toasts'

import { ActionForm } from './action-form'
import { PendingButton } from './pending-button'
import { unreachable } from './use-enhanced-form'
import { writeMarkdown } from './write-markdown'
import { trackWrite } from './writes-in-flight'

export interface DesignCommentMenuProps {
  /** The comment's id, which the panel ids are built from. */
  id: string
  fullname: string
  /** The post's fullname, which Copy as Markdown adds as context. Null leaves the row out. */
  post: string | null
  /** The post's id, for the delete action's poll. */
  postId: string
  permalink: string
  saved: boolean
  /** The comment is deleted or removed: no Save or Copy as Markdown. */
  gone: boolean
  /** The reader wrote it: Delete. */
  mine: boolean
  /** The id of the `<details>` that holds the edit form. Without one, there is no Edit row. */
  editPanelId: string | null
}

/**
 * The redesign's "..." menu on a comment. Save posts a form, so it works without JavaScript and
 * shows its result at once with it. Copy as Markdown, Edit and Delete need the browser: Edit opens
 * the comment's edit form, Delete asks first in a native popover.
 */
export function DesignCommentMenu({
  id,
  fullname,
  post,
  postId,
  permalink,
  saved,
  gone,
  mine,
  editPanelId,
}: DesignCommentMenuProps) {
  const [confirmed, setConfirmed] = useState(saved)
  const [view, setView] = useOptimistic(confirmed)
  const menuId = `comment-menu-${id}`
  const deleteId = `delete-${id}`

  /** The Save row is a plain form; this takes over its submit once the page is hydrated. */
  function onSubmit(event: FormEvent<HTMLElement>) {
    const form = event.target
    if (!(form instanceof HTMLFormElement) || !form.elements.namedItem('saved')) return
    event.preventDefault()
    const formData = new FormData(form)
    startTransition(async () => {
      setView(formData.get('saved') === 'true')
      const result = await trackWrite(setSaved(formData)).catch(unreachable<{ saved: boolean }>)
      startTransition(() => {
        if (result.ok) {
          setConfirmed(result.data.saved)
          toast({ tone: 'success', message: result.data.saved ? 'Saved' : 'Removed from saved' })
        } else toast({ tone: 'error', message: result.error.message })
      })
    })
  }

  function copy() {
    document.getElementById(menuId)?.hidePopover()
    writeMarkdown(fullname, post).then(
      () => toast({ tone: 'success', message: 'Copied as Markdown' }),
      (caught: unknown) =>
        toast({
          tone: 'error',
          message: caught instanceof Error ? caught.message : 'Could not copy.',
        }),
    )
  }

  function edit() {
    document.getElementById(menuId)?.hidePopover()
    const panel = document.getElementById(editPanelId ?? '')
    if (!(panel instanceof HTMLDetailsElement)) return
    panel.open = true
    panel.scrollIntoView({ block: 'nearest' })
    panel.querySelector('textarea')?.focus()
  }

  function remove() {
    document.getElementById(menuId)?.hidePopover()
    document.getElementById(deleteId)?.showPopover()
  }

  return (
    <>
      <span onSubmit={onSubmit} style={{ display: 'contents' }}>
        <CommentMenu
          commentId={id}
          copyMarkdown={gone || !post ? undefined : { onClick: copy }}
          delete={mine ? { onClick: remove } : undefined}
          edit={editPanelId ? { onClick: edit } : undefined}
          openOnReddit={`https://www.reddit.com${permalink}`}
          save={
            gone
              ? undefined
              : {
                  action: formAction(setSaved),
                  fields: (
                    <>
                      <input name="id" type="hidden" value={fullname} />
                      <input name="saved" type="hidden" value={String(!view)} />
                    </>
                  ),
                  saved: view,
                }
          }
        />
      </span>
      {mine ? (
        <div
          aria-label="Delete comment"
          className={styles.confirm}
          id={deleteId}
          popover="auto"
          role="dialog"
        >
          <p>Delete this comment? This can&apos;t be undone.</p>
          <div className={styles.confirmActions}>
            <Button
              popoverTarget={deleteId}
              popoverTargetAction="hide"
              size="sm"
              variant="secondary"
            >
              Cancel
            </Button>
            <ActionForm action={deleteCommentForm}>
              <input name="thing" type="hidden" value={fullname} />
              <input name="post" type="hidden" value={postId} />
              <PendingButton variant="danger">Delete</PendingButton>
            </ActionForm>
          </div>
        </div>
      ) : null}
    </>
  )
}
