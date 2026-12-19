'use client'

import { copyMarkdown } from '@/app/actions/things'

/** The action's own message, worth showing as is. */
class ActionError extends Error {}

/**
 * Puts a post or comment on the clipboard as Markdown. Safari only allows a clipboard write that
 * starts in the click, so the Server Action goes in as a promise. Throws with a message fit for
 * a toast.
 */
export async function writeMarkdown(fullname: string, post: string | null): Promise<void> {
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
  } catch (caught) {
    throw new Error(caught instanceof ActionError ? caught.message : 'Could not copy.')
  }
}
