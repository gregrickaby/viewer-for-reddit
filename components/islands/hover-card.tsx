'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'

import { loadHoverCard } from '@/app/actions/hover-card'
import styles from '@/components/hover-card/hover-card.module.css'
import { HOVER_CARD_ID, hoverCardTarget } from '@/lib/hover-card'

/** Hover cards are for a mouse or trackpad. Touch keeps the plain links. */
const POINTER_QUERY = '(hover: hover) and (pointer: fine)'

function subscribe(onChange: () => void) {
  const query = window.matchMedia(POINTER_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Interest invokers (`interestfor`) and a pointer that can hover. */
export function canShowHoverCards(): boolean {
  return (
    'interestForElement' in HTMLAnchorElement.prototype && window.matchMedia(POINTER_QUERY).matches
  )
}

type CardState =
  | { status: 'loading' }
  | { status: 'ready'; node: ReactNode }
  | { status: 'failed'; message: string }

/** An `interest` event names the link that showed the popover. */
interface InterestEvent extends Event {
  source?: Element | null
}

/**
 * The one hover card popover. Links to a subreddit or user point at it with
 * `interestfor`, and the browser shows it after a short hover or on focus. On each
 * `interest` this loads the card for that link once per page, rendered by a Server
 * Action. `HoverCardRoot` remounts it when the blur setting changes, since cards
 * are rendered with it. Without JavaScript, without interest invokers, or on touch, it renders
 * nothing, so `interestfor` points at no element and the links work as plain links.
 */
export function HoverCard() {
  const supported = useSyncExternalStore(subscribe, canShowHoverCards, () => false)
  const pathname = usePathname()
  // A new page starts with no cards, so the ones kept stay few and current.
  return supported ? <HoverCardPopover key={pathname} /> : null
}

function HoverCardPopover() {
  const popover = useRef<HTMLDivElement>(null)
  const requested = useRef(new Set<string>())
  const [current, setCurrent] = useState<string | null>(null)
  const [cards, setCards] = useState<ReadonlyMap<string, CardState>>(() => new Map())

  useEffect(() => {
    const element = popover.current
    if (!element) return

    function onInterest(event: Event) {
      const source = (event as InterestEvent).source
      const target = source instanceof HTMLAnchorElement ? hoverCardTarget(source.pathname) : null
      if (!target) return
      const { key, kind, name } = target
      setCurrent(key)
      if (requested.current.has(key)) return

      requested.current.add(key)
      const settle = (state: CardState, retry: boolean) => {
        if (retry) requested.current.delete(key)
        setCards((previous) => new Map(previous).set(key, state))
      }
      settle({ status: 'loading' }, false)
      loadHoverCard({ kind, name }).then(
        (result) =>
          result.ok
            ? settle({ status: 'ready', node: result.data }, false)
            : settle(
                { status: 'failed', message: result.error.message },
                result.error.code !== 'INVALID',
              ),
        () => settle({ status: 'failed', message: "Couldn't load this preview." }, true),
      )
    }

    element.addEventListener('interest', onInterest)
    return () => element.removeEventListener('interest', onInterest)
  }, [])

  const state = current ? cards.get(current) : undefined
  return (
    <div className={styles.popover} id={HOVER_CARD_ID} popover="hint" ref={popover}>
      {state?.status === 'ready' ? (
        state.node
      ) : state?.status === 'failed' ? (
        <div className={styles.card}>
          <p className={styles.notice}>{state.message}</p>
        </div>
      ) : (
        <div aria-busy="true" className={styles.card}>
          <span className={`skeleton ${styles.skeletonLine}`} />
          <span className={`skeleton ${styles.skeletonLine} ${styles.skeletonShort}`} />
        </div>
      )}
    </div>
  )
}
