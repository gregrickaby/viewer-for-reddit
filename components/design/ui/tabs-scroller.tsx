'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

import { Icon } from './icon'
import styles from './tabs.module.css'

/** How far an arrow reaches in: its width plus the gap before the tab it reveals, from the CSS. */
function reachOf(root: HTMLElement) {
  const style = getComputedStyle(root)
  return (
    parseFloat(style.getPropertyValue('--arrow')) +
    parseFloat(style.getPropertyValue('--arrow-gap'))
  )
}

interface More {
  start: boolean
  end: boolean
}

/**
 * Wraps the tabs row with an arrow on each side that has more tabs. The row stays a plain
 * scrolling element, so without JavaScript it scrolls sideways and the arrows stay hidden.
 */
export function TabsScroller({
  children,
  look,
}: {
  /** The server-rendered `nav` row, with an edge marker first and last. */
  children: ReactNode
  /** The row's look, which sets the gap its arrows pad by. */
  look: 'underline' | 'pill'
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const moreRef = useRef<More | null>(null)
  const handoff = useRef<'back' | 'forward' | null>(null)
  const [more, setMore] = useState<More | null>(null)

  useEffect(() => {
    const root = rootRef.current
    const row = root?.querySelector('nav')
    if (!root || !row) return
    const start = row.querySelector('[data-edge="start"]')
    const end = row.querySelector('[data-edge="end"]')
    if (!start || !end) return

    // A marker out of view means more tabs beyond it. Markers, not tabs, so one tab wider
    // than the row can't leave an arrow on for good.
    const observer = new IntersectionObserver(
      (entries) => {
        const next = { start: moreRef.current?.start ?? false, end: moreRef.current?.end ?? false }
        for (const entry of entries) {
          if (entry.target === start) next.start = !entry.isIntersecting
          if (entry.target === end) next.end = !entry.isIntersecting
        }
        // A cover that hides must not take focus with it: the opposite arrow gets it.
        const buttons = root.querySelectorAll('button')
        const [back, forward] = [buttons[0], buttons[1]]
        const active = document.activeElement
        if (!next.end && next.start && active === forward) handoff.current = 'back'
        if (!next.start && next.end && active === back) handoff.current = 'forward'
        moreRef.current = next
        setMore(next)
      },
      { root: row, rootMargin: '1px' },
    )
    observer.observe(start)
    observer.observe(end)

    // The row's own scrollLeft moves, never scrollIntoView, which can move the page.
    const center = () => {
      const current = row.querySelector<HTMLElement>('[aria-current]')
      if (!current) return
      const reach = reachOf(root)
      const edge = row.getBoundingClientRect()
      const box = current.getBoundingClientRect()
      const pad = parseFloat(getComputedStyle(row).paddingLeft)
      const covered = row.scrollLeft > 0 ? pad + reach : 0
      const coveredEnd = row.scrollLeft + row.clientWidth < row.scrollWidth - 1 ? reach : 0
      if (box.left >= edge.left + covered && box.right <= edge.right - coveredEnd) return
      const left = row.scrollLeft + (box.left + box.width / 2 - (edge.left + edge.width / 2))
      row.scrollTo({ left, behavior: 'instant' })
    }
    // Only a new width moves the row, so a reader's scroll stays where they put it.
    let width = -1
    const resize = new ResizeObserver(() => {
      if (row.clientWidth === width) return
      width = row.clientWidth
      center()
    })
    resize.observe(row)

    return () => {
      observer.disconnect()
      resize.disconnect()
    }
  }, [])

  // Focus moves once the new state is on screen, when the arrow it goes to is visible.
  useEffect(() => {
    const target = handoff.current
    if (!target) return
    handoff.current = null
    const buttons = rootRef.current?.querySelectorAll('button')
    buttons?.[target === 'back' ? 0 : 1]?.focus({ preventScroll: true })
  }, [more])

  function step(direction: 1 | -1) {
    const row = rootRef.current?.querySelector('nav')
    if (!row) return
    const edge = row.getBoundingClientRect()
    const pad = parseFloat(getComputedStyle(row).paddingLeft)
    const reach = reachOf(row)
    const left = edge.left + pad + reach
    const right = edge.right - reach
    const links = [...row.querySelectorAll('a')].map((link) => link.getBoundingClientRect())
    let delta = 0
    if (direction === 1) {
      // The tab cut off on the right goes to the left edge, after the back arrow.
      const cut = links.find((box) => box.right > right + 0.5)
      if (!cut) return
      delta = cut.left - left
      if (delta < 1) delta = cut.right - right
    } else {
      const cut = links.findLast((box) => box.left < left - 0.5)
      if (!cut) return
      delta = cut.right - right
      if (delta > -1) delta = cut.left - left
    }
    row.scrollTo({ left: row.scrollLeft + delta })
  }

  const arrows = [
    { side: 'start', icon: 'chevron-left', name: 'Previous tabs', direction: -1 },
    { side: 'end', icon: 'chevron-right', name: 'More tabs', direction: 1 },
  ] as const

  return (
    <div className={`${styles.root} ${styles[look]}`} ref={rootRef}>
      {children}
      {arrows.map((arrow) => (
        <div
          className={`${styles.cover} ${arrow.side === 'start' ? styles.coverStart : styles.coverEnd}`}
          data-shown={more?.[arrow.side] ?? false}
          hidden={more === null}
          key={arrow.side}
        >
          {/* Every tab is a link the keyboard reaches and scrolls to, so the arrow skips the tab order. */}
          <button
            aria-label={arrow.name}
            className={styles.arrow}
            onClick={() => step(arrow.direction)}
            tabIndex={-1}
            type="button"
          >
            <Icon name={arrow.icon} size={16} />
          </button>
        </div>
      ))}
    </div>
  )
}
