'use client'

import { useEffect, useRef, useSyncExternalStore, type FocusEvent, type MouseEvent } from 'react'

import { Toast } from '@/components/design/ui/toast'
import {
  dismiss,
  getServerSnapshot,
  getSnapshot,
  pause,
  resume,
  subscribe,
  type Toast as ToastData,
} from '@/lib/browser/toasts'

import styles from './toaster.module.css'

/**
 * The one toast region. It is a manual popover, so it sits in the top layer
 * above dialogs. Both live regions exist from the first render: screen readers
 * announce changes inside a region that is already there, and miss one that
 * arrives together with its message.
 */
export function Toaster() {
  const toasts = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const root = useRef<HTMLDivElement>(null)
  /** Where focus was before it came into the toasts, for when the last one closes. */
  const before = useRef<HTMLElement | null>(null)

  function remember(from: EventTarget | null) {
    // No origin means focus came back with the window: where it was before still stands.
    if (!from || (from instanceof Node && root.current?.contains(from))) return
    before.current = from instanceof HTMLElement ? from : null
  }

  /**
   * A keyboard reader's focus moves to the next toast, else the previous one, else back where it
   * was, instead of dropping to the top of the page. A pointer's click moves nothing, so it
   * doesn't hold the next toast's timer.
   */
  function close(id: number) {
    const focused = document.activeElement
    const item = focused?.closest(`[data-toast="${id}"]`)
    if (root.current && item && focused?.matches(':focus-visible')) {
      const buttons = [...root.current.querySelectorAll('button')]
      const index = buttons.findIndex((button) => button === focused)
      const next = buttons[index + 1] ?? buttons[index - 1]
      // The toasts are fixed on screen; the place on the page may have scrolled out of view.
      if (next) next.focus({ preventScroll: true })
      else before.current?.focus()
    }
    dismiss(id)
  }

  function renderToast(item: ToastData) {
    return <ToastItem item={item} key={item.id} onClose={() => close(item.id)} onEnter={remember} />
  }

  // Reopening moves the region to the top of the top layer, so a toast shows
  // above a dialog (the full-screen picture viewer) opened after the page loaded. A modal
  // dialog leaves it inert, so there it can be read but not closed or paused.
  useEffect(() => {
    const element = root.current
    if (!element?.showPopover) return
    // Reopening would move focus out of a toast the user is on.
    if (element.contains(document.activeElement)) return
    if (element.matches(':popover-open')) element.hidePopover()
    element.showPopover()
  }, [toasts])

  return (
    <div
      aria-label="Notifications"
      className={styles.root}
      popover="manual"
      ref={root}
      role="region"
    >
      <div aria-atomic="false" className={styles.region} role="status">
        {toasts.filter((item) => item.tone === 'success').map(renderToast)}
      </div>
      <div aria-atomic="false" className={styles.region} role="alert">
        {toasts.filter((item) => item.tone === 'error').map(renderToast)}
      </div>
    </div>
  )
}

function ToastItem({
  item,
  onClose,
  onEnter,
}: {
  item: ToastData
  onClose: () => void
  /** Called with what had focus before it came to this toast. */
  onEnter: (from: EventTarget | null) => void
}) {
  function onBlur(event: FocusEvent<HTMLDivElement>) {
    // The pointer still over it holds it when focus leaves.
    if (event.currentTarget.contains(event.relatedTarget)) return
    if (!event.currentTarget.matches(':hover')) resume(item.id)
  }

  function onFocus(event: FocusEvent<HTMLDivElement>) {
    pause(item.id)
    onEnter(event.relatedTarget)
  }

  // Focus inside still holds the toast when the pointer leaves it.
  function onMouseLeave(event: MouseEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(document.activeElement)) resume(item.id)
  }

  return (
    <Toast
      data-toast={item.id}
      message={item.message}
      onBlur={onBlur}
      onClose={onClose}
      onFocus={onFocus}
      onMouseEnter={() => pause(item.id)}
      onMouseLeave={onMouseLeave}
      tone={item.tone}
    />
  )
}
