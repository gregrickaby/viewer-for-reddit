'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

import { DesignCommentBox } from './design-comment-box'

/**
 * A comment's reply box, shown while its Reply `<details>` is open. A thread can show hundreds
 * of comments, so the comment box island mounts only once the details first opens. Until then it
 * holds `fallback`, the same form rendered on the server, which also posts without JavaScript.
 */
export function DesignReplyBox({
  parent,
  me,
  fallback,
}: {
  parent: string
  me: string
  fallback: ReactNode
}) {
  const root = useRef<HTMLDivElement>(null)
  const [opened, setOpened] = useState<{ draft: string } | null>(null)
  /** The caret in the server form, if the reader is typing there when the island takes over. */
  const caret = useRef<{ start: number; end: number } | null>(null)

  useEffect(() => {
    const details = root.current
      ?.closest('article')
      ?.querySelector<HTMLDetailsElement>('details[data-reply]')
    if (!details) return
    const open = () => {
      if (!details.open) return
      const field = root.current?.querySelector('textarea')
      if (field && field === document.activeElement) {
        caret.current = { start: field.selectionStart, end: field.selectionEnd }
      }
      const draft = field?.value ?? ''
      setOpened((current) => current ?? { draft })
    }
    // Opened before hydration: no `toggle` is coming.
    open()
    details.addEventListener('toggle', open)
    return () => details.removeEventListener('toggle', open)
  }, [])

  // After the box's own effects, so its draft is in.
  useEffect(() => {
    const at = caret.current
    const field = root.current?.querySelector('textarea')
    if (!opened || !at || !field) return
    caret.current = null
    field.focus()
    field.setSelectionRange(at.start, at.end)
  }, [opened])

  return (
    <div ref={root}>
      {opened ? (
        <DesignCommentBox draft={opened.draft} label="Reply" me={me} parent={parent} />
      ) : (
        fallback
      )}
    </div>
  )
}
