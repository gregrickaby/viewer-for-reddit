'use client'

import { useEffect, useRef, useState } from 'react'

import { ScrollTopButton } from '@/components/design/shell/scroll-top-button'
import { scrollToTop } from '@/lib/browser/scroll-to-top'

import styles from './scroll-to-top.module.css'

/** How far down the page the button appears. */
const SHOW_AFTER = 200

/**
 * A fixed button that returns to the top of the page once the reader has
 * scrolled past `SHOW_AFTER`, which is when a sentinel that tall at the top of
 * the page leaves the viewport. It shows from 768px up: on a phone the bottom tabs take its
 * place. It lives in the persistent layout, so it follows the reader across navigations. A post
 * over the page has its own, for the post's own scroll (`PostStack`).
 */
export function ScrollToTop() {
  const [visible, setVisible] = useState(false)
  const sentinel = useRef<HTMLSpanElement>(null)

  // An observer instead of a scroll listener: nothing runs while the reader scrolls.
  useEffect(() => {
    const target = sentinel.current
    if (!target) return
    const observer = new IntersectionObserver(([entry]) => setVisible(!entry!.isIntersecting))
    observer.observe(target)
    return () => observer.disconnect()
  }, [])

  function top() {
    scrollToTop(sentinel.current)
  }

  return (
    <>
      <span
        aria-hidden="true"
        className={styles.sentinel}
        ref={sentinel}
        style={{ blockSize: SHOW_AFTER }}
      />
      <div className={styles.place} data-scroll-to-top="">
        <ScrollTopButton onClick={top} shown={visible} />
      </div>
    </>
  )
}
