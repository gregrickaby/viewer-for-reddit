'use client'

import { useEffect, useLayoutEffect, useState, type RefObject } from 'react'

/**
 * Whether a comment holds something of the reader's: unsent text, an open reply or edit box, or
 * a send on its way.
 */
export function holdsInput(comment: Element): boolean {
  return (
    comment.querySelector(
      'details[data-reply][open], details[id^="edit-"][open], [data-sending] > li',
    ) !== null ||
    [...comment.querySelectorAll('textarea')].some((field) => field.value !== field.defaultValue)
  )
}

/**
 * Hides the page's copy of a comment the stream is showing, or gives it back. Replies under it
 * are drawn nowhere else, so a copy with any hides only its own content, and drops its name so
 * the comment is announced once.
 */
function setHandedOver(copy: HTMLElement, hidden: boolean) {
  const replies = hidden ? copy.querySelector(':scope > details > ul, :scope > ul') : null
  copy.style.display = hidden && !replies ? 'none' : ''
  if (replies) {
    const label = copy.getAttribute('aria-label')
    if (label !== null) copy.dataset.repliesOnly = label
    copy.removeAttribute('aria-label')
    copy.setAttribute('role', 'none')
    // Its fold control is hidden, so a folded one could not be opened.
    const details = copy.querySelector<HTMLDetailsElement>(':scope > details')
    if (details) details.open = true
  } else if (copy.dataset.repliesOnly !== undefined) {
    copy.setAttribute('aria-label', copy.dataset.repliesOnly)
    copy.removeAttribute('role')
    delete copy.dataset.repliesOnly
  }
}

/**
 * Which streamed comments still show, when `rendered` are the ones the page draws. A streamed
 * comment gives way to the page's copy, and once the page has drawn it, it never streams again:
 * one that left the page was deleted or removed. One holding the reader's input stays until
 * that is gone, with the page's copy hidden, so nothing typed is lost and nothing shows twice.
 */
export function useHandover(
  stream: RefObject<HTMLElement | null>,
  streamed: string[],
  rendered: string[],
): (id: string) => boolean {
  const [kept, setKept] = useState<ReadonlySet<string>>(() => new Set<string>())
  const [drawn, setDrawn] = useState(() => ({ last: rendered, ever: new Set(rendered) }))
  if (drawn.last !== rendered) {
    setDrawn({ last: rendered, ever: new Set([...drawn.ever, ...rendered]) })
  }
  const [checks, setChecks] = useState(0)

  useEffect(() => {
    const node = stream.current
    if (!node) return
    const check = () => setChecks((count) => count + 1)
    // A reset empties the fields only after its event.
    const afterReset = () => setTimeout(check)
    const observer = new MutationObserver(check)
    observer.observe(node, { subtree: true, childList: true, attributeFilter: ['open'] })
    node.addEventListener('input', check)
    node.addEventListener('reset', afterReset)
    return () => {
      observer.disconnect()
      node.removeEventListener('input', check)
      node.removeEventListener('reset', afterReset)
    }
  }, [stream])

  useLayoutEffect(() => {
    const node = stream.current
    if (!node) return
    const page = node.closest('section') ?? document
    const next = new Set(kept)
    for (const id of streamed) {
      if (!drawn.ever.has(id)) {
        next.add(id)
        continue
      }
      if (!kept.has(id)) continue
      const selector = `[id="c-${id}"]`
      const copy = node.querySelector(selector)
      const pageCopy = [...page.querySelectorAll<HTMLElement>(selector)].find(
        (element) => !node.contains(element),
      )
      const held = copy !== null && holdsInput(copy)
      if (pageCopy) setHandedOver(pageCopy, held)
      if (held) continue
      if (copy?.contains(document.activeElement)) {
        pageCopy?.querySelector<HTMLElement>('details[data-reply] > summary, a[href]')?.focus()
      }
      next.delete(id)
    }
    if (next.size === kept.size && [...next].every((id) => kept.has(id))) return
    // What is kept depends on the DOM, and has to settle before paint.
    // oxlint-disable-next-line react/set-state-in-effect
    setKept(next)
  }, [checks, drawn, kept, stream, streamed])

  return (id) => kept.has(id) || !drawn.ever.has(id)
}
