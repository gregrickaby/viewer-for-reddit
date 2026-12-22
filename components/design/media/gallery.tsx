'use client'

/* oxlint-disable nextjs/no-img-element -- the caller passes the renditions it wants as `srcSet` */
/* oxlint-disable jsx-a11y/no-noninteractive-tabindex, jsx-a11y/no-noninteractive-element-interactions -- the strip is a scroller, so it takes focus and the arrow keys */
import type { Route } from 'next'
import Link from 'next/link'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'

import { pictureAttributes } from '@/components/design/media/picture-link'
import { Icon } from '@/components/design/ui/icon'

import styles from './gallery.module.css'

/** The space between two slides. */
export const GAP = 8

/** How long one move takes, in milliseconds. */
const MOVE_MS = 250

/** The gallery starts loading its pictures once it is this close to the screen. */
const NEAR = '800px'

/** How many pictures past the current one are fetched. */
export const FETCH_AHEAD = 3

/** The accessible names of the arrows. */
export const NEXT_PAGE = 'Next page'
export const PREVIOUS_PAGE = 'Previous page'

/** A sideways wheel after this long a pause starts a new gesture. */
const WHEEL_GAP = 150

/** The settle fallback waits this long after the last scroll event. */
const QUIET_MS = 100

/** From this many slides on, the dots show a window and the far dots shrink. */
const WINDOW_FROM = 6

export interface GalleryImage {
  alt: string
  height: number
  src: string
  srcSet?: string
  width: number
}

interface GalleryItemBase {
  /** The text under the picture, clamped to two lines with a "more" button. */
  caption?: string
  /**
   * Where the picture links to, so it opens without JavaScript: a path in the app, such as a
   * post, goes through `next/link`; a full picture on another host is a plain link.
   */
  href?: string
  /** A stable key, such as the media id. */
  key: string
  /** An outbound link under the caption. */
  link?: { href: string; label: string }
}

export type GalleryItem = GalleryItemBase &
  ({ image: GalleryImage; media?: never } | { image?: never; media: ReactNode })

/** The dots the pill shows: the range of dots in the window, and the small ones at its ends. */
export function dotWindow(count: number, page: number) {
  if (count < WINDOW_FROM) return { edges: [] as number[], first: 0, last: count - 1 }
  const first = Math.max(0, page - 3)
  const last = Math.min(count - 1, page + 3)
  const edges = [page - 3, page + 3].filter((index) => index >= 0 && index < count)
  return { edges, first, last }
}

/** The slide a scroll offset rests on, from the distance scrolled and the width of one stop. */
export function pageAtScroll(distance: number, pitch: number, count: number): number {
  if (pitch <= 0 || count < 1) return 0
  return Math.min(count - 1, Math.max(0, Math.round(Math.abs(distance) / pitch)))
}

/** Where a move of `delta` from `from` lands, or `from` at either end: the gallery never wraps. */
export function stepTarget(from: number, delta: number, count: number): number {
  return Math.min(count - 1, Math.max(0, from + delta))
}

/**
 * Whether the gallery draws a picture's `<img>` itself. The picture it starts on (the first, unless
 * `initialPage` says otherwise) always has one. The rest wait until the gallery is near the
 * screen, then come up to `FETCH_AHEAD` before the lowest slide reached and past the furthest.
 * Before then they sit in `<noscript>`, which only a browser without scripting reads, so no
 * request is made for a picture nobody asked for.
 */
export function loadsNow(
  index: number,
  reach: number,
  near: boolean,
  lowest = 0,
  start = 0,
): boolean {
  return index === start || (near && index >= lowest - FETCH_AHEAD && index <= reach + FETCH_AHEAD)
}

/** What a screen reader hears after a move. */
export function positionText(page: number, count: number): string {
  return `Item ${page + 1} of ${count}`
}

function noSubscription() {
  return () => {}
}

/** False while the server HTML is made and while the page hydrates, true after. */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  )
}

function wantsLessMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

interface Moves {
  /** True while a move is running. */
  moving: () => boolean
  /** Moves one slide on from where the strip is going, or is. Returns false at an end. */
  step: (delta: number) => boolean
}

/** Controls that use the arrow keys themselves, such as a volume slider or a menu. */
const OWN_ARROWS =
  'input, select, textarea, [contenteditable]:not([contenteditable="false"]), [role="slider"], [role="menu"], [role="menubar"], [role="listbox"], [role="radiogroup"], [role="tablist"], [role="spinbutton"]'

function Caption({ caption, link }: Pick<GalleryItem, 'caption' | 'link'>) {
  const [expanded, setExpanded] = useState(false)
  const [overflowing, setOverflowing] = useState(false)
  const [scrolls, setScrolls] = useState(false)
  const textRef = useRef<HTMLParagraphElement>(null)

  useLayoutEffect(() => {
    const text = textRef.current
    if (!text) return
    const measure = () => {
      const cut = text.scrollHeight - text.clientHeight > 1
      if (expanded) setScrolls(cut)
      else setOverflowing(cut)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(text)
    return () => observer.disconnect()
  }, [expanded, caption, link])

  const toggle = overflowing || expanded
  return (
    <div className={styles.captionWrap}>
      <div
        className={styles.caption}
        data-expanded={expanded}
        data-single={link ? true : undefined}
      >
        {caption ? (
          <p
            aria-label={expanded && scrolls ? 'Caption text' : undefined}
            className={styles.captionText}
            ref={textRef}
            role={expanded && scrolls ? 'group' : undefined}
            tabIndex={expanded && scrolls ? 0 : undefined}
            title={caption}
          >
            {caption}
          </p>
        ) : null}
        {link || toggle ? (
          <div className={styles.captionRow}>
            {link ? (
              <a
                className={styles.captionLink}
                href={link.href}
                rel="noopener nofollow ugc"
                target="_blank"
              >
                {link.label}
              </a>
            ) : null}
            {toggle ? (
              <button
                aria-expanded={expanded}
                className={styles.more}
                onClick={() => setExpanded(!expanded)}
                type="button"
              >
                {expanded ? 'less' : 'more'}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** A path on this site, such as a post. Anything with a host, in either form, is another site's. */
function isInApp(href: string) {
  return href.startsWith('/') && !href.startsWith('//')
}

/** A slide's picture link: `next/link` for a page in the app, so a post opens over the page, else a plain link. */
function PictureLink({
  children,
  extra,
  href,
  label,
  onClick,
  zoom,
}: {
  children: ReactNode
  /** The attributes that hand the picture to the full-screen viewer. */
  extra: ReturnType<typeof pictureAttributes> | undefined
  href: string
  label: string | undefined
  onClick: (event: MouseEvent<HTMLAnchorElement>) => void
  zoom: boolean
}) {
  const className = zoom ? `${styles.hit} ${styles.zoom}` : styles.hit
  return isInApp(href) ? (
    <Link
      aria-label={label}
      className={className}
      href={href as Route}
      onClick={onClick}
      {...extra}
    >
      {children}
    </Link>
  ) : (
    <a aria-label={label} className={className} href={href} onClick={onClick} {...extra}>
      {children}
    </a>
  )
}

function Slide({
  count,
  fill,
  index,
  inert,
  item,
  onOpen,
  phase,
  priority,
  sizes,
}: {
  count: number
  /** Draws no blurred copy behind the picture. */
  fill: boolean
  index: number
  inert: boolean
  item: GalleryItem
  onOpen?: (index: number, event: MouseEvent<HTMLAnchorElement>) => void
  /** `show` draws the picture, `wait` leaves it out for now, `fallback` puts it in `<noscript>`. */
  phase: 'fallback' | 'show' | 'wait'
  priority: boolean
  sizes: string
}) {
  const [broken, setBroken] = useState(false)
  const pictureRef = useRef<HTMLImageElement>(null)
  const image = item.image

  // A picture that failed before the page hydrated never reports it. A full-screen view is
  // only ever drawn on the client, so its pictures report through `onError`.
  const shown = phase === 'show'
  useEffect(() => {
    if (fill) return
    const picture = pictureRef.current
    if (picture && picture.complete && picture.naturalWidth === 0 && picture.currentSrc) {
      setBroken(true)
    }
  }, [fill, shown])

  const shared = {
    decoding: 'async' as const,
    height: image?.height,
    loading:
      phase === 'fallback' || (index === 0 && !priority) ? ('lazy' as const) : ('eager' as const),
    sizes,
    srcSet: image?.srcSet,
    src: image?.src,
    width: image?.width,
  }
  const sharp = image ? (
    <img
      {...shared}
      alt={image.alt}
      className={styles.picture}
      fetchPriority={priority && index === 0 ? 'high' : undefined}
      onError={() => setBroken(true)}
      ref={pictureRef}
    />
  ) : null
  const blurred =
    image && !fill ? (
      <div aria-hidden="true" className={styles.backdropFrame}>
        <img {...shared} alt="" aria-hidden="true" className={styles.backdrop} />
      </div>
    ) : null
  const picture = image ? (
    broken ? (
      phase === 'show' && <span className={styles.alt}>{image.alt}</span>
    ) : phase === 'show' ? (
      sharp
    ) : phase === 'fallback' ? (
      <noscript>{sharp}</noscript>
    ) : null
  ) : null

  return (
    <div
      aria-label={`${index + 1} of ${count}`}
      aria-roledescription="slide"
      className={broken ? `${styles.slide} ${styles.broken}` : styles.slide}
      inert={inert}
      role="group"
    >
      {image && !broken ? (
        phase === 'show' ? (
          blurred
        ) : phase === 'fallback' ? (
          <noscript>{blurred}</noscript>
        ) : null
      ) : null}
      {image && item.href ? (
        <PictureLink
          extra={onOpen ? undefined : pictureAttributes(image, item.caption)}
          href={item.href}
          label={shown ? undefined : image.alt}
          onClick={(event) => onOpen?.(index, event)}
          zoom={Boolean(onOpen)}
        >
          {picture}
        </PictureLink>
      ) : image ? (
        <div className={styles.hit}>{picture}</div>
      ) : (
        <div className={styles.media}>{item.media}</div>
      )}
      {item.caption || item.link ? <Caption caption={item.caption} link={item.link} /> : null}
    </div>
  )
}

/**
 * reddit.com's picture gallery: a strip of slides that swipes sideways with scroll snap, over a
 * box that keeps one height. Arrows, the keyboard and a swipe all move it, and the page it
 * rests on is read from the strip, so they never disagree. The dots only show where it is.
 */
export function Gallery({
  fill = false,
  initialPage = 0,
  items,
  label,
  onOpen,
  onPageChange,
  priority = false,
  sizes = '(min-width: 768px) 620px, 100vw',
}: {
  /**
   * Fills the box it is in, with no round corners or edge line, and draws each picture whole at
   * no more than its own size over the box's own color. Every picture near the current one
   * loads at once. For a full-screen view.
   */
  fill?: boolean
  /** The slide it starts on, so the pictures around it load first and not the first picture's. */
  initialPage?: number
  /** The pictures, in order. */
  items: GalleryItem[]
  /** The accessible name of the gallery. */
  label: string
  /** Runs when a slide's picture link is clicked; call `preventDefault()` to open your own view. */
  onOpen?: (index: number, event: MouseEvent<HTMLAnchorElement>) => void
  /** Runs with the page in view, at first and after every move. */
  onPageChange?: (page: number) => void
  /** Loads the first picture at once and with high priority. */
  priority?: boolean
  /** The `sizes` hint for each picture's `srcSet`. */
  sizes?: string
}) {
  const count = items.length
  const many = count > 1
  const hydrated = useHydrated()
  const start = Math.min(Math.max(0, initialPage), Math.max(0, count - 1))
  const [page, setPage] = useState(start)
  const [reach, setReach] = useState(start)
  const [lowest, setLowest] = useState(start)
  const [near, setNear] = useState(fill)
  const [announcement, setAnnouncement] = useState('')
  const [parity, setParity] = useState<0 | 1 | undefined>(undefined)
  const rootRef = useRef<HTMLDivElement>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  const movesRef = useRef<Moves | null>(null)
  const seeded = useRef(false)

  // The pictures wait until the gallery is within reach of the screen.
  useEffect(() => {
    const root = rootRef.current
    if (!root || !many) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        setNear(true)
        observer.disconnect()
      },
      { rootMargin: NEAR },
    )
    observer.observe(root)
    return () => observer.disconnect()
  }, [many])

  // The strip owns the page: scrolling is read, never mirrored from a counter.
  useEffect(() => {
    const strip = stripRef.current
    if (!strip || !many) return

    const hasScrollEnd = 'onscrollend' in window
    let width = strip.getBoundingClientRect().width
    let target: number | null = null
    let frame = 0
    let move = 0
    let quiet: ReturnType<typeof setTimeout> | undefined

    // The fractional width: a rounded one drifts a pixel a slide, which shows by slide 20.
    const pitch = () => strip.getBoundingClientRect().width + GAP
    const sign = () => (getComputedStyle(strip).direction === 'rtl' ? -1 : 1)
    const offsetOf = (index: number) => sign() * index * pitch()
    const read = () => pageAtScroll(strip.scrollLeft, pitch(), count)
    // A gallery that starts past the first slide begins there, unless the strip is already there.
    if (!seeded.current) {
      seeded.current = true
      if (start > 0 && read() === 0) strip.scrollLeft = offsetOf(start)
    }
    let current = read()
    let settled = current
    const show = (next: number) => {
      if (next !== current) setParity(next % 2 === 0 ? 0 : 1)
      current = next
      setPage(next)
      setReach((reached) => Math.max(reached, next))
      setLowest((reached) => Math.min(reached, next))
    }
    // Where the strip really is wins over any counter: it may have scrolled before this ran, or
    // while the gallery was hidden, or the slides may have changed.
    const attach = () => {
      setParity(undefined)
      setPage(current)
      setReach((reached) => Math.max(reached, current))
      setLowest((reached) => Math.min(reached, current))
    }
    attach()
    // A scroll the reader makes moves focus off the slide it leaves, which is about to go inert.
    const follow = (next: number) => {
      if (next !== current && strip.children[current]?.contains(document.activeElement)) {
        strip.focus({ preventScroll: true })
      }
      show(next)
    }
    const settle = () => {
      if (target !== null || move) return
      follow(read())
      if (current === settled) return
      settled = current
      setAnnouncement(positionText(current, count))
    }
    const stopMove = () => {
      if (move) cancelAnimationFrame(move)
      move = 0
      target = null
      strip.style.removeProperty('scroll-snap-type')
    }
    const finish = () => {
      move = 0
      strip.style.removeProperty('scroll-snap-type')
      target = null
      settle()
    }
    const goTo = (index: number) => {
      if (move) cancelAnimationFrame(move)
      target = index
      show(index)
      const from = strip.scrollLeft
      const to = offsetOf(index)
      if (wantsLessMotion() || from === to) {
        strip.scrollLeft = to
        finish()
        return
      }
      // Snapping would pull each frame back to a stop, so it waits until the move is done.
      strip.style.scrollSnapType = 'none'
      const begin = performance.now()
      const tick = (now: number) => {
        const done = Math.min(1, (now - begin) / MOVE_MS)
        const eased = done < 0.5 ? 2 * done * done : 1 - (-2 * done + 2) ** 2 / 2
        strip.scrollLeft = from + (to - from) * eased
        if (done < 1) move = requestAnimationFrame(tick)
        else {
          strip.scrollLeft = to
          finish()
        }
      }
      move = requestAnimationFrame(tick)
    }

    movesRef.current = {
      moving: () => move !== 0,
      step: (delta) => {
        const from = target ?? current
        const to = stepTarget(from, delta, count)
        if (to === from) return false
        goTo(to)
        return true
      },
    }

    const onScroll = () => {
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0
          if (target !== null || strip.getBoundingClientRect().width !== width) return
          follow(read())
        })
      }
      if (hasScrollEnd) return
      clearTimeout(quiet)
      quiet = setTimeout(settle, QUIET_MS)
    }
    // A hand on the strip takes over from a move that is still running.
    const onTouch = () => {
      if (!move) return
      stopMove()
      follow(read())
    }
    // Most wheels scroll the page; only a sideways one is meant for the strip.
    // A trackpad keeps sending sideways events after the strip has stopped, so only the first of a gesture counts.
    let lastSideways = -Infinity
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) >= Math.abs(event.deltaX)) return
      const now = performance.now()
      const starts = now - lastSideways >= WHEEL_GAP
      lastSideways = now
      if (starts) onTouch()
    }
    const resize =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(() => {
            const next = strip.getBoundingClientRect().width
            if (next === width) return
            width = next
            if (move) stopMove()
            strip.scrollLeft = offsetOf(current)
          })

    strip.addEventListener('scroll', onScroll, { passive: true })
    if (hasScrollEnd) strip.addEventListener('scrollend', settle)
    strip.addEventListener('pointerdown', onTouch, { passive: true })
    strip.addEventListener('touchstart', onTouch, { passive: true })
    strip.addEventListener('wheel', onWheel, { passive: true })
    resize?.observe(strip)
    return () => {
      strip.removeEventListener('scroll', onScroll)
      strip.removeEventListener('scrollend', settle)
      strip.removeEventListener('pointerdown', onTouch)
      strip.removeEventListener('touchstart', onTouch)
      strip.removeEventListener('wheel', onWheel)
      resize?.disconnect()
      if (frame) cancelAnimationFrame(frame)
      if (move) cancelAnimationFrame(move)
      clearTimeout(quiet)
      strip.style.removeProperty('scroll-snap-type')
      movesRef.current = null
    }
  }, [count, many, start])

  const reported = Math.min(page, count - 1)
  useEffect(() => {
    if (count > 0) onPageChange?.(reported)
  }, [count, onPageChange, reported])

  if (count === 0) return null

  function step(delta: number) {
    return movesRef.current?.step(delta) ?? false
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return
    }
    if (!many || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
    const strip = event.currentTarget
    if (event.target instanceof Element && event.target.closest(OWN_ARROWS)) return
    const rtl = getComputedStyle(strip).direction === 'rtl'
    // The strip would scroll by a few pixels itself; the gallery moves a whole slide instead.
    event.preventDefault()
    if (event.repeat && (movesRef.current?.moving() || wantsLessMotion())) return
    const moved = step((event.key === 'ArrowRight') !== rtl ? 1 : -1)
    // The slide that held focus is out of reach now, so the strip keeps it.
    if (moved && document.activeElement !== strip) strip.focus({ preventScroll: true })
  }

  const shown = Math.min(page, count - 1)
  const dots = dotWindow(count, shown)
  const arrows = [
    {
      disabled: shown === 0,
      delta: -1,
      icon: 'caret-left',
      name: PREVIOUS_PAGE,
      side: styles.previous,
    },
    {
      disabled: shown === count - 1,
      delta: 1,
      icon: 'caret-right',
      name: NEXT_PAGE,
      side: styles.next,
    },
  ] as const

  return (
    <div
      aria-label={label}
      aria-roledescription={many ? 'carousel' : undefined}
      className={styles.root}
      data-fill={fill ? true : undefined}
      data-pictures={onOpen ? undefined : ''}
      ref={rootRef}
      role="group"
    >
      <div className={styles.box}>
        {many
          ? arrows.map((arrow) => (
              <button
                aria-disabled={arrow.disabled}
                aria-label={arrow.name}
                className={`${styles.arrow} ${arrow.side}`}
                key={arrow.name}
                onClick={() => {
                  if (!arrow.disabled) step(arrow.delta)
                }}
                type="button"
              >
                <Icon name={arrow.icon} size={16} />
              </button>
            ))
          : null}
        <div
          aria-label={many ? 'Slides' : undefined}
          className={styles.strip}
          onKeyDown={onKeyDown}
          ref={stripRef}
          role="group"
          tabIndex={many ? 0 : undefined}
        >
          {items.map((item, index) => (
            <Slide
              count={count}
              fill={fill}
              index={index}
              inert={hydrated && many && index !== shown}
              item={item}
              key={item.key}
              onOpen={onOpen}
              phase={
                loadsNow(index, reach, near, lowest, start)
                  ? 'show'
                  : hydrated
                    ? 'wait'
                    : 'fallback'
              }
              priority={priority}
              sizes={sizes}
            />
          ))}
        </div>
        {many ? (
          <div
            aria-hidden="true"
            className={styles.pill}
            style={
              {
                '--first': dots.first,
                '--page': shown,
                '--visible': dots.last - dots.first + 1,
              } as CSSProperties
            }
          >
            <div className={styles.dotWindow}>
              <div className={styles.dots}>
                {items.map((item, index) => (
                  <span
                    className={
                      dots.edges.includes(index) ? `${styles.dot} ${styles.edge}` : styles.dot
                    }
                    key={item.key}
                  />
                ))}
                <span className={styles.current} data-parity={parity} />
              </div>
            </div>
          </div>
        ) : null}
      </div>
      <p aria-live="polite" className="visually-hidden" role="status">
        {announcement}
      </p>
    </div>
  )
}
