/**
 * The element that scrolls `el` vertically, or `null` for the window. A post
 * opened over a page on a touch screen scrolls on its own (`PostStack`);
 * everything else scrolls with the window.
 */
export function scrollRoot(el: Element | null) {
  const root = el?.closest<HTMLElement>('[data-scroll-root]')
  return root && /auto|scroll/.test(getComputedStyle(root).overflowY) ? root : null
}
