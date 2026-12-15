import { ViewTransition, type ReactNode } from 'react'

/*
 * Motion primitives. All are Server Components: `<ViewTransition>`
 * needs no client code. `default="none"` keeps each one out of unrelated transitions.
 */

/**
 * Starts the slide in the direction of travel: React starts a view transition when a
 * `<ViewTransition>` mounts, and `base.css` slides the root snapshot by the link's
 * transition type. It names nothing, so the page isn't captured at its full height.
 * Goes in each page, never a layout.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return <ViewTransition default="none">{children}</ViewTransition>
}

/** Wraps a Suspense fallback: the skeleton slides down and out when data arrives. */
export function SkeletonExit({ children }: { children: ReactNode }) {
  return (
    <ViewTransition default="none" exit="slide-down">
      {children}
    </ViewTransition>
  )
}

/** Wraps Suspense content: it slides up into place. */
export function Reveal({ children }: { children: ReactNode }) {
  return (
    <ViewTransition default="none" enter="slide-up">
      {children}
    </ViewTransition>
  )
}

/**
 * Crossfades same-route changes (sort, page) when `contentKey` changes. The new key
 * mounts a boundary, which starts a view transition, and the root snapshot does the
 * crossfade. It names nothing, so the feed isn't captured at its full height, and no
 * two routes that render a feed pair up.
 */
export function ContentReveal({
  contentKey,
  children,
}: {
  contentKey: string
  children: ReactNode
}) {
  return (
    <ViewTransition default="none" key={contentKey}>
      {children}
    </ViewTransition>
  )
}
