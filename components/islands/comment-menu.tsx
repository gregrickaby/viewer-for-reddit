'use client'

import { startTransition, useEffect, useOptimistic, useRef, useState, type FormEvent } from 'react'

import { deleteComment } from '@/app/actions/comments'
import { setSaved } from '@/app/actions/things'
import { CommentMenu as CommentMenuView } from '@/components/design/comments/comment-menu'
import { Button } from '@/components/design/ui/button'
import { ConfirmPanel } from '@/components/design/ui/confirm-panel'
import { unreachable, useEnhancedForm } from '@/components/islands/hooks/use-enhanced-form'
import { formAction } from '@/lib/actions/form-action'
import { toast } from '@/lib/browser/toasts'

import { useMarkDeleted } from './thread-me'
import { writeMarkdown } from './write-markdown'
import { trackWrite } from './writes-in-flight'

interface CommentMenuProps {
  /** What tells this menu's button from the others, such as `comment by fern, 3 hr. ago`. */
  about?: string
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
 * The "..." menu on a comment. Save posts a form, so it works without JavaScript and
 * shows its result at once with it. Copy as Markdown, Edit and Delete need the browser: Edit opens
 * the comment's edit form, Delete asks first.
 */
export function CommentMenu({
  about,
  id,
  fullname,
  post,
  postId,
  permalink,
  saved,
  gone,
  mine,
  editPanelId,
}: CommentMenuProps) {
  const [confirmed, setConfirmed] = useState(saved)
  const [view, setView] = useOptimistic(confirmed)
  const menuId = `comment-menu-${id}`
  const deleteId = `delete-${id}`
  const aboutId = `${menuId}-about`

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
          message: caught instanceof Error ? caught.message : "Couldn't copy.",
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
        <CommentMenuView
          about={about ? aboutId : undefined}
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
        {about ? (
          <span hidden id={aboutId}>
            {about}
          </span>
        ) : null}
      </span>
      {mine ? <DeleteConfirm id={deleteId} postId={postId} thing={fullname} /> : null}
    </>
  )
}

/**
 * Asks before a comment is deleted. Its form posts without script; with it, the button says it is
 * working and a failure shows in the panel, or as a toast once the panel is closed.
 */
function DeleteConfirm({ id, postId, thing }: { id: string; postId: string; thing: string }) {
  const form = useRef<HTMLFormElement>(null)
  const markDeleted = useMarkDeleted()
  const { error, formProps, isPending } = useEnhancedForm(deleteComment, {
    inlineError: true,
    optimistic: () => {},
    settled: (result) => {
      const panel = document.getElementById(id)
      if (result.ok) {
        panel?.hidePopover()
        markDeleted(thing)
      }
      // Cancel may have closed the panel while the delete was on its way: its error would go unseen.
      else if (!panel?.matches(':popover-open')) {
        toast({ tone: 'error', message: result.error.message })
      }
    },
  })

  // A button only takes focus from a press in some browsers, so a failure puts it there.
  useEffect(() => {
    if (!isPending && error) form.current?.querySelector('button')?.focus()
  }, [error, isPending])

  return (
    <ConfirmPanel
      body="This can't be undone."
      confirm={
        <form {...formProps} aria-busy={isPending || undefined} ref={form}>
          <input name="thing" type="hidden" value={thing} />
          <input name="post" type="hidden" value={postId} />
          <Button
            aria-busy={isPending}
            aria-disabled={isPending}
            // A second press while the first is on its way sends nothing.
            onClick={(event) => {
              if (isPending) event.preventDefault()
            }}
            type="submit"
          >
            {isPending ? 'Deleting…' : 'Delete'}
          </Button>
        </form>
      }
      error={isPending ? null : error}
      id={id}
      title="Delete this comment?"
    />
  )
}
