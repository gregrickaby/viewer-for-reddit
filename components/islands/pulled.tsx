'use client'

import { unstable_rethrow } from 'next/navigation'
import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import type { PullRequest } from '@/app/actions/pull'
import { useReturnFromPost } from '@/components/islands/hooks/use-return-from-post'
import {
  noteRendered,
  now,
  Rendered,
  renderedAt,
  savedSince,
  savesInFlight,
} from '@/components/islands/kept'
import { InPost, isPostOpen, watchPostOpen } from '@/components/islands/post-open'
import type { ActionResult } from '@/lib/actions/result'
import { registerPullRead } from '@/lib/browser/pull-refresh'
import { holdsUnsentText } from '@/lib/browser/unsent-text'

const PullCount = createContext(0)

/** How the appended pages of the section around a component say whether there are any. */
const NoteLaterPages = createContext<(appended: boolean) => void>(() => {})

const UNSENT = 'Send or clear your comment first.'

interface Read {
  /** When it was asked for. */
  asked: number
  result: Promise<ActionResult<ReactNode> | null>
}

/*
 * Reads asked for by a pull, by the server render they were made over, for when its page is
 * mounted again: the reads of saved items still on their way, and what the newest read drew for
 * any section.
 */
const reading = new WeakMap<object, Read>()
const redrawn = new WeakMap<object, { asked: number; node: ReactNode }>()

/** The requests that list the reader's saved items: `/saved` and their profile's Saved tab. */
function listsSaved(request: PullRequest) {
  return request.type === 'saved' || (request.type === 'profile' && request.section === 'saved')
}

function keptDraw(children: ReactNode) {
  return typeof children === 'object' && children !== null ? redrawn.get(children)?.node : undefined
}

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

/** Says whether pages were appended under the section around the calling component. */
export function useNoteLaterPages(appended: boolean) {
  const note = use(NoteLaterPages)
  useEffect(() => {
    note(appended)
    return () => note(false)
  }, [appended, note])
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
 * A list of saved items is also read on arrival, and on return from a post opened over it, when
 * something was saved or unsaved since it was drawn. A save still on its way on arrival or return
 * is waited for. On return, a list with pages appended to it is left as it is, since reading it
 * would drop them and lose the reader's place. On arrival, a list that already has pages appended
 * is read anyway, which drops them. One that had none when the read began keeps a page appended
 * during it, so the save doesn't show until a later arrival or a pull.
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
    node: keptDraw(children),
    pulls: 0,
  })
  if (drawn.from !== children) {
    setDrawn({ from: children, node: keptDraw(children), pulls: drawn.pulls })
  }
  const shown = drawn.from === children && drawn.node !== undefined ? drawn.node : children

  /** `join` settles for a read already on its way, unless something was saved since. */
  const read = useEffectEvent(async (join = false) => {
    const from = children
    const unsent = () => request.type === 'thread' && holdsDraft(inPost)
    const refused = { error: UNSENT, apply: () => {} }
    if (unsent()) return refused
    const drawn = typeof from === 'object' && from !== null ? from : null
    const list = listsSaved(request) ? drawn : null
    let pending = join && list ? reading.get(list) : undefined
    if (!pending || savedSince(pending.asked)) {
      // What is read is as old as the asking: a change made while it was on its way is newer.
      const asked = now()
      // Imported here: the action imports every section it can draw, and they import this file.
      // A server error rejects.
      const result = import('@/app/actions/pull')
        .then(({ loadPulled }) => loadPulled(request))
        .catch((error: unknown) => {
          // A redirect, such as signing out, is already on its way.
          unstable_rethrow(error)
          return null
        })
      const started = { asked, result }
      pending = started
      if (list) {
        reading.set(list, started)
        const done = () => {
          if (reading.get(list) === started) reading.delete(list)
        }
        result.then(done, done)
      }
    }
    const { asked } = pending
    const result = await pending.result
    // Typed while the read was on its way.
    if (unsent()) return refused
    return {
      error: result?.ok ? null : (result?.error.message ?? "Couldn't reach the server. Try again."),
      apply: () => {
        if (!result?.ok) return
        if (drawn) {
          // A read asked for later may have answered first.
          if ((redrawn.get(drawn)?.asked ?? 0) > asked) return
          redrawn.set(drawn, { asked, node: result.data })
        }
        noteRendered(result.data, asked)
        setDrawn((now) =>
          now.from === from ? { from, node: result.data, pulls: now.pulls + 1 } : now,
        )
      },
    }
  })
  // A hidden route's effects are cleaned up, so only what is on screen is registered.
  useEffect(() => registerPullRead(() => read(), inPost), [inPost])

  /** Whether pages were appended under this section, which a redraw drops. */
  const laterPages = useRef(false)
  function noteLaterPages(appended: boolean) {
    laterPages.current = appended
  }

  // Only on arrival and return, so a press on the list itself doesn't redraw it under the
  // reader's finger.
  const arrive = useEffectEvent(() => {
    if (!listsSaved(request) || !savedSince(renderedAt(shown))) return
    // A kept page can arrive with pages appended, which this read drops. One appended while the
    // read is on its way is where the reader is now, so that list is left alone.
    const before = laterPages.current
    read(true).then(
      (result) => {
        if (before || !laterPages.current) result.apply()
      },
      // A redirect, such as signing out, is already on its way.
      () => {},
    )
  })
  const [returns, setReturns] = useState(0)
  useReturnFromPost(() => {
    if (!laterPages.current) setReturns((count) => count + 1)
  })
  // Tabs of one route swap `children` in place, and a kept tab is an arrival too.
  useEffect(() => {
    arrive()
    const sent = savesInFlight()
    if (!sent.length) return
    const before = laterPages.current
    // Another post, or leaving, before the answer: the next return or arrival looks instead.
    let away = isPostOpen()
    const stop = watchPostOpen(() => {
      away ||= isPostOpen()
    })
    Promise.all(sent).then((accepted) => {
      if (!away && (before || !laterPages.current) && accepted.includes(true)) arrive()
    })
    return () => {
      away = true
      stop()
    }
  }, [returns, children])

  return (
    <NoteLaterPages value={noteLaterPages}>
      <PullCount value={drawn.pulls}>
        <Rendered from={shown}>{shown}</Rendered>
      </PullCount>
    </NoteLaterPages>
  )
}
