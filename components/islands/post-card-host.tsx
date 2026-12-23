'use client'

import {
  createContext,
  startTransition,
  useContext,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'

import { report, setFollowed, setHidden } from '@/app/actions/things'
import { HiddenPost } from '@/components/design/post/hidden-post'
import { SignInAgainPanel } from '@/components/design/shell/sign-in-again-panel'
import { ReportPanel } from '@/components/design/ui/report-panel'
import { unreachable } from '@/components/islands/hooks/use-enhanced-form'
import { useToggleQueue } from '@/components/islands/hooks/use-toggle-queue'
import {
  forget,
  keep,
  keptSince,
  Rendered,
  useKept,
  useRenderedAt,
} from '@/components/islands/kept'
import { useUnderPost } from '@/components/islands/post-open'
import { toast } from '@/lib/browser/toasts'
import { SITE_REPORT_REASONS } from '@/lib/report-reasons'

import { focusAfterRow } from './focus-after-row'
import { trackWrite } from './writes-in-flight'

/** What the card's controls ask of the host that wraps the card. */
interface PostActions {
  following: boolean
  toggleFollow: () => void
  hide: () => void
  openReport: () => void
  /** The reader deleted the post: its card goes, and the post page goes back. */
  deleted: () => void
}

const PostActionsContext = createContext<PostActions | null>(null)

/** The actions of the post card this is inside. Throws outside a `PostCardHost`. */
export function usePostActions(): PostActions {
  const actions = useContext(PostActionsContext)
  if (!actions) throw new Error('usePostActions needs a PostCardHost around it')
  return actions
}

type Panel =
  | {
      kind: 'report'
      state: 'choosing' | 'sending' | 'sent' | 'failed' | 'sign-in'
      chosen?: string
      error?: string
      signInHref: string
    }
  | { kind: 'hide'; signInHref: string }

const UNDO_FAILED = "Couldn't undo. Try again."

function form(values: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(values)) data.set(key, value)
  return data
}

/** Where sign-in sends the reader back to: the page they are on, with its query. */
function signInHref(): string {
  return `/api/auth/login?next=${encodeURIComponent(location.pathname + location.search)}`
}

function isOpen(id: string): boolean {
  return document.getElementById(id)?.matches(':popover-open') ?? false
}

/**
 * Wraps one post card in a Home feed. It holds what outlives the card: whether the post is
 * hidden (the card gives way to "Post hidden" with Undo, and comes back on Undo), the Follow
 * state, and the report and sign-in panels, so a report that hides the card doesn't take its
 * own thank-you with it. The card's controls reach it through `usePostActions`. A panel is
 * mounted only once it is asked for, and again only after it closes.
 *
 * The server doesn't say whether a post is followed: after a reload, a followed post offers
 * "Follow post" again.
 *
 * A post hidden or reported since this page was rendered is left out when the reader comes back
 * to a list, the way a deleted one is. That includes coming back from a post opened over the list,
 * even if Reddit confirms the change after that. A list's own "Post hidden" row stays until the
 * list is mounted again. On the post page, coming back shows the post.
 *
 * A deleted post draws nothing but the post page's back link, wherever its card is.
 *
 * Hide and Undo go through a queue (`useToggleQueue`): one request at a time, so fast presses
 * never send a request twice and the card never ends up differing from Reddit.
 */
export function PostCardHost({
  back,
  children,
  fullname,
  id,
}: {
  /** The post page's back link, which the card holds, kept above "Post hidden". */
  back?: ReactNode
  children: ReactNode
  fullname: string
  /** The post's id, which the panels' ids are built from. */
  id: string
}) {
  const since = useRenderedAt(children)
  const hiddenNow = () => keptSince('hidden', fullname, since) ?? false
  const [view, setView] = useState<'card' | 'hidden'>('card')
  const [leftOut, setLeftOut] = useState(() => !back && hiddenNow())
  const [undoing, setUndoing] = useState(false)
  const [undoError, setUndoError] = useState<string | null>(null)
  /** The Follow state asked for, while Reddit has yet to answer. */
  const [wanted, setWanted] = useState<boolean | null>(null)
  const followed = useKept('followed', fullname, 0) ?? false
  const following = wanted ?? followed
  const [panel, setPanel] = useState<Panel | null>(null)
  const gone = useKept('deleted', fullname, 0) ?? false

  const root = useRef<HTMLDivElement>(null)
  const panelNow = useRef<Panel | null>(null)
  const viewNow = useRef<'card' | 'hidden'>('card')
  /** Set by a press of Hide or Undo, so focus follows it once the card or the row is drawn. */
  const moveFocus = useRef(false)
  const reporting = useRef(false)
  const hiding = useRef(false)

  const reportId = `report-${id}`
  const hideId = `hide-${id}`

  function show(next: Panel | null) {
    panelNow.current = next
    setPanel(next)
  }

  function showView(next: 'card' | 'hidden') {
    viewNow.current = next
    setView(next)
  }

  const hideQueue = useToggleQueue(false, {
    // Kept from the answer, which arrives whether or not the card is still on screen.
    send: async (target) => {
      const result = await setHidden(form({ id: fullname, hidden: String(target) }))
      if (result.ok) {
        if (target) keep('hidden', fullname, true)
        else forget('hidden', fullname)
      }
      return result
    },
    known: hiddenNow,
    onBusy: (busy) => {
      hiding.current = busy
    },
    onFailure: ({ target, error }) => {
      if (error.code === 'SCOPE') show({ kind: 'hide', signInHref: signInHref() })
      else if (target) {
        // The Undo row is about to give way to the card: focus follows it back to "...".
        moveFocus.current = true
        toast({ tone: 'error', message: error.message })
      } else setUndoError(UNDO_FAILED)
    },
    onSettled: (confirmed) => {
      setUndoing(false)
      showView(confirmed ? 'hidden' : 'card')
    },
  })

  const followQueue = useToggleQueue(false, {
    send: async (target) => {
      const result = await setFollowed(form({ id: fullname, followed: String(target) }))
      if (result.ok) keep('followed', fullname, target)
      return result
    },
    known: () => keptSince('followed', fullname, 0) ?? false,
    onBusy: () => {},
    onFailure: ({ error }) => toast({ tone: 'error', message: error.message }),
    onSettled: () => setWanted(null),
  })

  function hide() {
    moveFocus.current = true
    setUndoError(null)
    // An open "..." panel is closed before the card it is in goes.
    for (const popover of root.current?.querySelectorAll<HTMLElement>('[popover]') ?? []) {
      if (popover.matches(':popover-open')) popover.hidePopover()
    }
    showView('hidden')
    hideQueue.request(true)
  }

  function undo() {
    moveFocus.current = true
    setUndoError(null)
    setUndoing(true)
    // The row is only there while Reddit has the post hidden, whatever this render knows.
    hideQueue.request(false, true)
  }

  function toggleFollow() {
    const next = !following
    setWanted(next)
    followQueue.request(next)
  }

  function openReport() {
    // Closed while sending: the panel is still here, and opens again as it was.
    if (reporting.current) {
      document.getElementById(reportId)?.showPopover()
      return
    }
    show({ kind: 'report', state: 'choosing', signInHref: '' })
  }

  function submitReport(formData: FormData) {
    const current = panelNow.current
    if (current?.kind !== 'report' || reporting.current) return
    const chosen = String(formData.get('reason') ?? '')
    reporting.current = true
    show({ ...current, state: 'sending', chosen, error: undefined })

    startTransition(async () => {
      let result
      try {
        result = await trackWrite(report(formData)).catch(unreachable<void>)
        if (result.ok) keep('hidden', fullname, true)
      } finally {
        reporting.current = false
      }
      const open = isOpen(reportId)
      if (result.ok) {
        // Reddit hides a reported post itself, so this is its state now, not a request to make.
        hideQueue.adopt(true)
        moveFocus.current = false
        setUndoError(null)
        showView('hidden')
        if (open) show({ kind: 'report', state: 'sent', signInHref: '' })
        else {
          show(null)
          toast({ tone: 'success', message: 'Report sent. The post is hidden.' })
        }
      } else if (result.error.code === 'SCOPE') {
        if (open) show({ kind: 'report', state: 'sign-in', signInHref: signInHref() })
        else show({ kind: 'hide', signInHref: signInHref() })
      } else if (open) {
        show({
          kind: 'report',
          state: 'failed',
          chosen,
          error: result.error.message,
          signInHref: '',
        })
      } else {
        show(null)
        toast({ tone: 'error', message: result.error.message })
      }
    })
  }

  function deleted() {
    // On the post page the back link leaves, to where the reader came from or else the community.
    if (back) root.current?.querySelector<HTMLElement>('nav[aria-label="Breadcrumb"] a')?.click()
    else focusAfterRow(root.current)
    keep('deleted', fullname, true)
  }

  /*
   * Undo and Report are forms without an action, answered here: a form action runs in a
   * transition, which would hold back the busy and sending states until Reddit answers. Other
   * forms in the card (vote, save) are left alone.
   */
  function onSubmit(event: FormEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement
    if (target.closest('[data-hidden-post]')) {
      event.preventDefault()
      undo()
    } else if (target.closest(`[id="${reportId}"]`) && target instanceof HTMLFormElement) {
      event.preventDefault()
      submitReport(new FormData(target))
    }
  }

  // Runs when the page is mounted, and again when the reader comes back to it.
  const arrive = useEffectEvent(() => {
    if (hiding.current) return
    showView('card')
    setLeftOut(!back && hiddenNow())
  })
  useLayoutEffect(() => arrive(), [])

  /*
   * A list stays mounted under an opened post, so it looks again when the post closes, and when
   * Reddit confirms a hide or report after that. This card's own hide or report keeps its row:
   * it sets the view in the same tick as it records the change.
   */
  const under = useUnderPost()
  const recorded = useKept('hidden', fullname, since)
  const look = useEffectEvent(() => {
    if (hiding.current || viewNow.current === 'hidden') return
    const leaves = !back && hiddenNow()
    // Focus the card holds, such as the link that opened the post, would fall to the page's top.
    if (leaves && root.current?.contains(document.activeElement)) focusAfterRow(root.current)
    setLeftOut(leaves)
  })
  useEffect(() => {
    if (!under) look()
  }, [under, recorded])

  // Focus follows a press of Hide or Undo: Undo when the card goes, the "..." button when it returns.
  useEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    const target =
      view === 'hidden'
        ? root.current?.querySelector<HTMLElement>('[data-hidden-post] button')
        : root.current?.querySelector<HTMLElement>('[aria-label="More"]')
    target?.focus()
  }, [view])

  // A panel opens as soon as it is mounted, and goes when it closes, unless a report is on its way.
  const panelId = panel?.kind === 'hide' ? hideId : panel ? reportId : null
  const panelKind = panel?.kind
  useEffect(() => {
    if (!panelId) return
    const element = document.getElementById(panelId)
    if (!element) return
    const onToggle = (event: Event) => {
      if ((event as ToggleEvent).newState !== 'closed') return
      const now = panelNow.current
      const sending = now?.kind === 'report' && now.state === 'sending'
      if (!sending) show(null)
      // The browser returns focus to the menu row that opened the panel, which is gone by now,
      // and at this event focus is still on a button inside the panel that just closed.
      const active = document.activeElement
      if (active && active !== document.body && !element.contains(active)) return
      const target =
        viewNow.current === 'hidden'
          ? root.current?.querySelector<HTMLElement>('[data-hidden-post] button')
          : root.current?.querySelector<HTMLElement>('[aria-label="More"]')
      target?.focus({ preventScroll: true })
    }
    element.addEventListener('toggle', onToggle)
    if (!element.matches(':popover-open')) element.showPopover()
    return () => element.removeEventListener('toggle', onToggle)
  }, [panelId, panelKind])

  const actions: PostActions = { deleted, following, hide, openReport, toggleFollow }

  return (
    <PostActionsContext value={actions}>
      <div onSubmit={onSubmit} ref={root}>
        {gone || leftOut ? (
          // Lists collapse the row this is in.
          <div data-post-deleted="">{back}</div>
        ) : view === 'card' ? (
          <Rendered from={children}>{children}</Rendered>
        ) : (
          <div data-hidden-post="">
            {back}
            <HiddenPost error={undoError} pending={undoing} />
          </div>
        )}
        {panel?.kind === 'hide' ? (
          <SignInAgainPanel action="hide" id={hideId} signInHref={panel.signInHref} />
        ) : null}
        {panel?.kind === 'report' ? (
          panel.state === 'sign-in' ? (
            <ReportPanel id={reportId} signInHref={panel.signInHref} state="sign-in" />
          ) : (
            <ReportPanel
              chosen={panel.chosen}
              error={panel.error}
              fields={<input name="id" type="hidden" value={fullname} />}
              id={reportId}
              siteRules={SITE_REPORT_REASONS}
              state={panel.state}
            />
          )
        ) : null}
      </div>
    </PostActionsContext>
  )
}
