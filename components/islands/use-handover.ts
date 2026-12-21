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
 * Which of the `rendered` comments, those a refreshed page draws, the stream still shows. A
 * streamed comment gives way to the page's copy, but not while it holds the reader's input:
 * then it stays and the page's copy is hidden, so nothing typed is lost and nothing shows twice.
 */
export function useHandover(
  stream: RefObject<HTMLElement | null>,
  streamed: string[],
  rendered: string[],
): ReadonlySet<string> {
  const [kept, setKept] = useState<ReadonlySet<string>>(() => new Set<string>())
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
      if (!rendered.includes(id)) {
        next.add(id)
        continue
      }
      if (!kept.has(id)) continue
      const selector = `[id="c-${id}"]`
      const copy = node.querySelector(selector)
      const drawn = [...page.querySelectorAll<HTMLElement>(selector)].find(
        (element) => !node.contains(element),
      )
      const held = copy !== null && holdsInput(copy)
      if (drawn) drawn.style.display = held ? 'none' : ''
      if (held) continue
      if (copy?.contains(document.activeElement)) {
        drawn?.querySelector<HTMLElement>('details[data-reply] > summary, a[href]')?.focus()
      }
      next.delete(id)
    }
    if (next.size === kept.size && [...next].every((id) => kept.has(id))) return
    // What is kept depends on the DOM, and has to settle before paint.
    // oxlint-disable-next-line react/set-state-in-effect
    setKept(next)
  }, [checks, kept, rendered, stream, streamed])

  return kept
}
