'use client'

import { useEffect, useRef, useSyncExternalStore, type FocusEvent } from 'react'

import {
  dismiss,
  getServerSnapshot,
  getSnapshot,
  pause,
  resume,
  subscribe,
  type Toast,
} from '@/lib/toasts'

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
    <div className={styles.root} popover="manual" ref={root}>
      <div aria-atomic="false" className={styles.region} role="status">
        {toasts.filter((item) => item.tone === 'success').map(renderToast)}
      </div>
      <div aria-atomic="false" className={styles.region} role="alert">
        {toasts.filter((item) => item.tone === 'error').map(renderToast)}
      </div>
    </div>
  )
}

function renderToast(item: Toast) {
  return <ToastItem item={item} key={item.id} />
}

function ToastItem({ item }: { item: Toast }) {
  function onBlur(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) resume(item.id)
  }

  return (
    <div
      className={styles.toast}
      data-tone={item.tone}
      onBlur={onBlur}
      onFocus={() => pause(item.id)}
      onMouseEnter={() => pause(item.id)}
      onMouseLeave={() => resume(item.id)}
    >
      <p className={styles.message}>{item.message}</p>
      <button
        aria-label="Close notification"
        className={styles.close}
        onClick={() => dismiss(item.id)}
        type="button"
      >
        <svg aria-hidden="true" focusable="false" height="14" viewBox="0 0 14 14" width="14">
          <path d="M3 3l8 8M11 3l-8 8" />
        </svg>
      </button>
    </div>
  )
}
