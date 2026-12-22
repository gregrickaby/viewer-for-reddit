'use client'

import { PostMenu as PostMenuView } from '@/components/design/post/post-menu'
import { toast } from '@/lib/browser/toasts'

import { DeleteConfirm } from './delete-confirm'
import { usePostActions } from './post-card-host'
import { writeMarkdown } from './write-markdown'

/**
 * The "..." menu on a post card, wired to the card's host: Follow post, Hide, Report,
 * Copy as Markdown and Open on Reddit. A deleted post has no Copy as Markdown, and a post that is
 * gone can't be reported. The reader's own post has Delete post, which asks first, in place of
 * Report.
 */
export function PostMenu({
  fullname,
  id,
  mine = false,
  permalink,
  removal,
}: {
  fullname: string
  id: string
  /** The reader wrote it: Delete post. */
  mine?: boolean
  permalink: string
  removal: 'removed' | 'deleted' | null
}) {
  const { deleted, following, hide, openReport, toggleFollow } = usePostActions()
  const deleteId = `delete-post-${id}`

  function copy() {
    document.getElementById(`post-menu-${id}`)?.hidePopover()
    writeMarkdown(fullname, null).then(
      () => toast({ tone: 'success', message: 'Copied as Markdown' }),
      (caught: unknown) =>
        toast({
          tone: 'error',
          message: caught instanceof Error ? caught.message : "Couldn't copy.",
        }),
    )
  }

  function remove() {
    document.getElementById(`post-menu-${id}`)?.hidePopover()
    document.getElementById(deleteId)?.showPopover()
  }

  return (
    <>
      <PostMenuView
        about={`post-title-${id}`}
        copyMarkdown={removal === 'deleted' ? undefined : { onClick: copy }}
        delete={mine ? { onClick: remove } : undefined}
        follow={{ following, onClick: toggleFollow }}
        hide={{ onClick: hide }}
        openOnReddit={`https://www.reddit.com${permalink}`}
        postId={id}
        report={removal === null && !mine ? { onClick: openReport } : undefined}
      />
      {mine ? (
        <DeleteConfirm
          id={deleteId}
          onDeleted={deleted}
          thing={fullname}
          title="Delete this post?"
        />
      ) : null}
    </>
  )
}
