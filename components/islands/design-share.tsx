'use client'

import { Action } from '@/components/design/action'
import { toast } from '@/lib/toasts'

/**
 * The redesign's Share button: the device's share sheet where it has one, else the post's address
 * on the clipboard. Closing the sheet is not a failure.
 */
export function DesignShare({
  permalink,
  title,
  place = 'post',
}: {
  permalink: string
  title: string
  /** `comment` is the plain button in a comment's row, named by its visible label. */
  place?: 'post' | 'comment'
}) {
  async function share() {
    const url = new URL(permalink, location.origin).href
    try {
      if (typeof navigator.share === 'function' && navigator.canShare?.({ url }) !== false) {
        await navigator.share({ title, url })
        return
      }
      await navigator.clipboard.writeText(url)
      toast({ tone: 'success', message: 'Link copied' })
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === 'AbortError') return
      toast({ tone: 'error', message: `Couldn't share this ${place}.` })
    }
  }

  return place === 'comment' ? (
    <Action icon="share" label="Share" onClick={share} place="comment" />
  ) : (
    <Action aria-label="Share" icon="share" label="Share" onClick={share} place="post" />
  )
}
