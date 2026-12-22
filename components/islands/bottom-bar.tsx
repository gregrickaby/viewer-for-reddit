'use client'

import { useEffect, useRef, useState, type FocusEvent, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'

import { BottomTabs, type BottomTab } from '@/components/design/shell/bottom-tabs'
import { usePagePath } from '@/components/islands/hooks/use-page-path'
import { scrollRoot } from '@/lib/browser/scroll-root'
import { scrollToTop } from '@/lib/browser/scroll-to-top'
import { currentHref } from '@/lib/nav-current'

import styles from './bottom-bar.module.css'

/** How far the page scrolls before the bar shrinks, and how far down from its highest point an opened bar stays. */
const SHRINK_AFTER = 64

/**
 * The bottom tab bar of a phone, shrunk to a round button once the reader scrolls past the top 64px
 * of the page. The button opens the bar and puts focus on the current tab. An opened bar stays
 * while the reader scrolls up and shrinks again after they scroll 64px down from the highest point
 * they reached. It never shrinks around keyboard focus. Back at the top it is the full bar again.
 * Server-rendered, it is the full bar with every tab a link.
 *
 * The tab for the page being shown is read from the address in the browser, so it follows client
 * navigations; the tabs' own `current` flags stand until the address is known. `path` stands in
 * for the address.
 */
export function BottomBar({ path, tabs: given }: { path?: string; tabs: BottomTab[] }) {
  const pathname = usePagePath()
  const address = path ?? pathname
  const here = address
    ? currentHref(
        address,
        given.map((tab) => tab.href),
      )
    : null
  const tabs = address ? given.map((tab) => ({ ...tab, current: tab.href === here })) : given
  const [shrunk, setShrunk] = useState(false)
  const [past, setPast] = useState(false)
  const sentinel = useRef<HTMLSpanElement>(null)
  const host = useRef<HTMLDivElement>(null)
  // The bar wanted to shrink while keyboard focus was inside it, so it shrinks when focus leaves.
  const held = useRef(false)

  function shrink() {
    const keyboard = [...(host.current?.querySelectorAll<HTMLElement>('a, button') ?? [])].some(
      (item) => item.matches(':focus-visible'),
    )
    if (keyboard) {
      held.current = true
      return
    }
    held.current = false
    setShrunk(true)
  }

  // An observer instead of a scroll listener: nothing runs while the reader scrolls near the top.
  useEffect(() => {
    const target = sentinel.current
    if (!target) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry!.isIntersecting) {
        held.current = false
        setPast(false)
        setShrunk(false)
      } else {
        setPast(true)
        shrink()
      }
    })
    observer.observe(target)
    return () => observer.disconnect()
  }, [])

  // Only an opened bar past the top needs to follow the scroll.
  useEffect(() => {
    if (!past || shrunk) return
    const scroller = scrollRoot(host.current) ?? window
    const position = () =>
      scroller === window ? window.scrollY : (scroller as HTMLElement).scrollTop
    let highest = position()
    function onScroll() {
      const y = position()
      if (y < highest) highest = y
      else if (y - highest >= SHRINK_AFTER) shrink()
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => scroller.removeEventListener('scroll', onScroll)
  }, [past, shrunk])

  // Focus on a tab that is leaving moves to the button, so it isn't lost.
  useEffect(() => {
    if (!shrunk || !host.current) return
    if (host.current.querySelector('ul')?.contains(document.activeElement)) {
      host.current.querySelector('button')?.focus({ preventScroll: true })
    }
  }, [shrunk])

  function open() {
    held.current = false
    flushSync(() => setShrunk(false))
    const links = host.current?.querySelectorAll<HTMLElement>('a')
    const current = host.current?.querySelector<HTMLElement>('a[aria-current="page"]')
    ;(current ?? links?.[0])?.focus({ preventScroll: true })
  }

  function leave(event: FocusEvent) {
    if (!held.current || event.currentTarget.contains(event.relatedTarget as Node | null)) return
    held.current = false
    setShrunk(true)
  }

  function pressCurrent(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return
    }
    event.preventDefault()
    scrollToTop(event.currentTarget)
  }

  return (
    <>
      <span aria-hidden="true" className={styles.sentinel} ref={sentinel} />
      <div className={styles.host} onBlur={leave} ref={host}>
        <BottomTabs onCurrent={pressCurrent} onShow={open} shrunk={shrunk} tabs={tabs} />
      </div>
    </>
  )
}
