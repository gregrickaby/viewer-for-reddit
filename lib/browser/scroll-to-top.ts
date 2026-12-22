import { scrollRoot } from '@/lib/browser/scroll-root'

/**
 * Scrolls the scroller that holds `from` (a post's own, or the window) to the top: smoothly, or
 * at once when the reader asks for less motion.
 */
export function scrollToTop(from: Element | null) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ;(scrollRoot(from) ?? window).scrollTo({ top: 0, behavior: calm ? 'instant' : 'smooth' })
}
