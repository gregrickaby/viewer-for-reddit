'use client'

import { unstable_rethrow } from 'next/navigation'
import { createContext, use, useEffect, useEffectEvent, useState, type ReactNode } from 'react'

import type { PullRequest } from '@/app/actions/pull'
import { InPost } from '@/components/islands/post-open'
import { registerPullRead } from '@/lib/browser/pull-refresh'
import { holdsUnsentText } from '@/lib/browser/unsent-text'

const PullCount = createContext(0)

const UNSENT = 'Send or clear your comment first.'

/** A new post and comments could drop a reply box, with what was typed in it. */
function holdsDraft(inPost: boolean) {
  const scope = inPost ? '[data-post-stack]' : 'main'
  const scoped = document.querySelector(scope) !== null
  // A hidden route or post stays in the document, under an inline `display: none`.
  return holdsUnsentText(
    document,
    (field) =>
      (!scoped || field.closest(scope) !== null) &&
      // A search not yet sent is no draft, and a pull leaves its field alone.
      !field.closest('search') &&
      !field.closest('[style*="display: none"]'),
  )
}

/**
 * How many pulls the section around this component has drawn. State built on the section as it
 * was, such as appended pages, is dropped when this changes.
 */
export function usePullCount() {
  return use(PullCount)
}

interface Props {
  request: PullRequest
  children: ReactNode
}

/**
 * The section the server rendered (a feed's first page, a post and its comments, or one of the
 * reader's lists) until a pull to refresh reads it again. Nothing else on the page is read, and
 * a refused read leaves the screen as it was. A later server render, such as after a new
 * comment, replaces what the pull drew.
 *
 * To make a section pullable: wrap it in `Pulled`, draw it with a `draw*` function the page
 * shares, and add its request to `loadPulled`.
 *
 * @summary the part of a page that pull to refresh reads again
 */
export function Pulled({ request, children }: Props) {
  const inPost = use(InPost)
  const [drawn, setDrawn] = useState<{ from: ReactNode; node?: ReactNode; pulls: number }>({
    from: children,
    pulls: 0,
  })
  if (drawn.from !== children) setDrawn({ from: children, pulls: drawn.pulls })

  const read = useEffectEvent(async () => {
    const from = children
    const unsent = () => request.type === 'thread' && holdsDraft(inPost)
    const refused = { error: UNSENT, apply: () => {} }
    if (unsent()) return refused
    // Imported here: the action imports every section it can draw, and they import this file.
    // A server error rejects.
    const result = await import('@/app/actions/pull')
      .then(({ loadPulled }) => loadPulled(request))
      .catch((error: unknown) => {
        // A redirect, such as signing out, is already on its way.
        unstable_rethrow(error)
        return null
      })
    // Typed while the read was on its way.
    if (unsent()) return refused
    return {
      error: result?.ok ? null : (result?.error.message ?? "Couldn't reach the server. Try again."),
      apply: () => {
        if (!result?.ok) return
        setDrawn((now) =>
          now.from === from ? { from, node: result.data, pulls: now.pulls + 1 } : now,
        )
      },
    }
  })
  // A hidden route's effects are cleaned up, so only what is on screen is registered.
  useEffect(() => registerPullRead(() => read(), inPost), [inPost])

  return (
    <PullCount value={drawn.pulls}>
      {drawn.from === children && drawn.node !== undefined ? drawn.node : children}
    </PullCount>
  )
}
