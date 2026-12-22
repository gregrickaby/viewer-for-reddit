/**
 * The element that scrolls `el` vertically, or `null` for the window. A post
 * opened over a page on a touch screen scrolls on its own (`PostStack`);
 * everything else scrolls with the window. While a menu locks it (`overflow-y: hidden`) it is the
 * same element.
 */
export function scrollRoot(el: Element | null) {
  const root = el?.closest<HTMLElement>('[data-scroll-root]')
  return root && /auto|scroll|hidden/.test(getComputedStyle(root).overflowY) ? root : null
}
