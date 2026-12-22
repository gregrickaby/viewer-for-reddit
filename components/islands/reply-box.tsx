'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'

import { CommentBox } from './comment-box'

/**
 * A comment's reply box, shown while its Reply `<details>` is open. A thread can show hundreds
 * of comments, so the comment box island mounts only once the details first opens. Until then it
 * holds `fallback`, the same form rendered on the server, which also posts without JavaScript.
 */
export function ReplyBox({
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
    // A press on Reply, by pointer or key, also puts the cursor in the box. It happens in the
    // press itself, or a phone would not raise its keyboard.
    const press = (event: Event) => {
      if (details.open) return
      event.preventDefault()
      details.open = true
      flushSync(open)
      root.current?.querySelector('textarea')?.focus()
    }
    const summary = details.querySelector('summary')
    // Opened before hydration: no `toggle` is coming.
    open()
    summary?.addEventListener('click', press)
    details.addEventListener('toggle', open)
    return () => {
      summary?.removeEventListener('click', press)
      details.removeEventListener('toggle', open)
    }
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
        <CommentBox draft={opened.draft} label="Reply" me={me} parent={parent} />
      ) : (
        fallback
      )}
    </div>
  )
}
