'use client'

import { PostMenu } from '@/components/design/post-menu'
import { toast } from '@/lib/toasts'

import { usePostActions } from './post-card-host'
import { writeMarkdown } from './write-markdown'

/**
 * The "..." menu on a post card, wired to the card's host: Follow post, Hide, Report,
 * Copy as Markdown and Open on Reddit. A deleted post has no Copy as Markdown, and a post that is
 * gone can't be reported.
 */
export function DesignPostMenu({
  fullname,
  id,
  permalink,
  removal,
}: {
  fullname: string
  id: string
  permalink: string
  removal: 'removed' | 'deleted' | null
}) {
  const { following, hide, openReport, toggleFollow } = usePostActions()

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

  return (
    <PostMenu
      about={`post-title-${id}`}
      copyMarkdown={removal === 'deleted' ? undefined : { onClick: copy }}
      follow={{ following, onClick: toggleFollow }}
      hide={{ onClick: hide }}
      openOnReddit={`https://www.reddit.com${permalink}`}
      postId={id}
      report={removal === null ? { onClick: openReport } : undefined}
    />
  )
}
