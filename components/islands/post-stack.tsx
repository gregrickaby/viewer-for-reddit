'use client'

import { usePathname } from 'next/navigation'
import { Suspense, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

import { isPostPath, postIdOf, stepsBeforePost } from '@/lib/back-label'

import { InPost, useMarkPostOpen } from './post-open'
import styles from './post-stack.module.css'
import { ScrollToTop } from './scroll-to-top'

/** Snapping this much of the empty view into sight counts as going back. */
const BACK_AT = 0.99

/**
 * A post over the page it was opened from, as a stack drill-down: a sideways
 * scroll-snap strip with an empty view over the page, then the post. On a touch
 * screen, swiping right is the browser's own scroll, so the post follows the
 * thumb and snaps; landing on the empty view goes back. On anything else (a
 * mouse, or no pointer at all) the post takes the page's place instead
 * (layout.module.css).
 *
 * Next keeps a slot's last page through soft navigation to a route the slot
 * doesn't match, so the stack leaves the moment the path changes. The path is
 * read behind its own Suspense boundary, so the post still prerenders.
 */
export function PostStack({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <OnOwnPath>{children}</OnOwnPath>
    </Suspense>
  )
}

/**
 * Renders the stack only on the path the post opened at. Decided during render,
 * so a stale post never covers, or hides from Next's scroll handling, the next page.
 */
function OnOwnPath({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const [own] = useState(pathname)
  if (pathname !== own) return null
  return <Stack postId={postIdOf(own) ?? ''}>{children}</Stack>
}

/**
 * How many entries back the page under the post is: past the ones the post added
 * itself (a comment sort, more replies). Without the Navigation API, one.
 */
function stepsBack(postId: string): number {
  const navigation = window.navigation
  const current = navigation?.currentEntry?.index
  if (!navigation || current === undefined) return 1
  return stepsBeforePost(navigation.entries(), current, postId, window.location.origin) ?? 1
}

function Stack({ children, postId }: { children: ReactNode; postId: string }) {
  const stack = useRef<HTMLDivElement>(null)
  const gap = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)

  useMarkPostOpen()

  // Before the first paint, so the post never shows at the empty view.
  useLayoutEffect(() => {
    const strip = stack.current!
    if (!window.matchMedia('(pointer: coarse)').matches) return
    strip.scrollLeft = strip.scrollWidth
    const opener = document.activeElement
    content.current!.focus({ preventScroll: true })
    // The page underneath stays on screen for the swipe, out of reach.
    const page = [...strip.parentElement!.children].filter(
      (el): el is HTMLElement => el !== strip && el instanceof HTMLElement && !el.inert,
    )
    for (const el of page) el.inert = true

    let gone = false
    // Going back arms once the strip has scrolled to the post. Its styles can arrive
    // after this effect, while it isn't a sideways scroller yet: then each resize
    // moves it to the post, and a fully shown empty view does the same.
    const atPost = () =>
      strip.scrollWidth > strip.clientWidth &&
      strip.scrollLeft >= strip.scrollWidth - strip.clientWidth - 1
    let shown = atPost()
    const toPost = () => {
      if (shown) return
      strip.scrollLeft = strip.scrollWidth
      shown = atPost()
    }
    // Only a swipe goes back. A script or find-in-page that scrolls the strip
    // sideways, such as `scrollIntoView` with an inline alignment, lands on the
    // post again.
    let touched = false
    const onTouch = () => {
      touched = true
    }
    strip.addEventListener('touchstart', onTouch, { passive: true })
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (gone || entry!.intersectionRatio < BACK_AT) return
        if (!shown || !touched) {
          shown = false
          return toPost()
        }
        gone = true
        window.history.go(-stepsBack(postId))
      },
      { root: strip, threshold: BACK_AT },
    )
    observer.observe(gap.current!)
    const resize = new ResizeObserver(toPost)
    resize.observe(strip)
    // A traversal that stays on this post (no Navigation API to count the post's
    // own entries) brings the post back into view, ready for another swipe.
    const onPopState = () => {
      if (!isPostPath(window.location.pathname, postId)) return
      gone = false
      strip.scrollLeft = strip.scrollWidth
    }
    window.addEventListener('popstate', onPopState)
    return () => {
      window.removeEventListener('popstate', onPopState)
      strip.removeEventListener('touchstart', onTouch)
      observer.disconnect()
      resize.disconnect()
      for (const el of page) el.inert = false
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [postId])

  return (
    <InPost value>
      <div className={styles.stack} data-post-stack="" ref={stack}>
        <div aria-hidden="true" className={styles.gap} ref={gap} />
        <div className={styles.view}>
          <div className={styles.content} data-scroll-root="" ref={content} tabIndex={-1}>
            <ScrollToTop />
            {children}
          </div>
        </div>
      </div>
    </InPost>
  )
}
