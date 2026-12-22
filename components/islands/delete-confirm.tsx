'use client'

import { useEffect, useRef } from 'react'

import { deleteThing } from '@/app/actions/comments'
import { Button } from '@/components/design/ui/button'
import { ConfirmPanel } from '@/components/design/ui/confirm-panel'
import { useEnhancedForm } from '@/components/islands/hooks/use-enhanced-form'
import { toast } from '@/lib/browser/toasts'

/**
 * Asks before a post or comment is deleted. Its form posts without script; with it, the button
 * says it is working and a failure shows in the panel, or as a toast once the panel is closed.
 */
export function DeleteConfirm({
  id,
  onDeleted,
  postId,
  thing,
  title,
}: {
  /** The panel's id, which the menu row opens. */
  id: string
  /** Runs once Reddit has deleted it, after the panel closes. */
  onDeleted: () => void
  /** For a comment, its post's id, which the action polls. */
  postId?: string
  /** The fullname of what goes. */
  thing: string
  title: string
}) {
  const form = useRef<HTMLFormElement>(null)
  const { error, formProps, isPending } = useEnhancedForm(deleteThing, {
    inlineError: true,
    optimistic: () => {},
    settled: (result) => {
      const panel = document.getElementById(id)
      if (result.ok) {
        panel?.hidePopover()
        onDeleted()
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
          {postId === undefined ? null : <input name="post" type="hidden" value={postId} />}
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
      title={title}
    />
  )
}
