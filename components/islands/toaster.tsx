'use client'

import { useEffect, useRef, useSyncExternalStore, type FocusEvent } from 'react'

import { Toast } from '@/components/design/toast'
import {
  dismiss,
  getServerSnapshot,
  getSnapshot,
  pause,
  resume,
  subscribe,
  type Toast as ToastData,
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

function renderToast(item: ToastData) {
  return <ToastItem item={item} key={item.id} />
}

function ToastItem({ item }: { item: ToastData }) {
  function onBlur(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) resume(item.id)
  }

  return (
    <Toast
      message={item.message}
      onBlur={onBlur}
      onClose={() => dismiss(item.id)}
      onFocus={() => pause(item.id)}
      onMouseEnter={() => pause(item.id)}
      onMouseLeave={() => resume(item.id)}
      tone={item.tone}
    />
  )
}
