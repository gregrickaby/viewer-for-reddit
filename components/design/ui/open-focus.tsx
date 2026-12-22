'use client'

/**
 * Marks the link or button before it in the same list item as the one a popover focuses when it
 * opens, by giving it the `autofocus` attribute the browser's popover focusing steps look for.
 * React's `autoFocus` prop writes that attribute only into server HTML, and a row rendered on a
 * client navigation has none, so this sets it from script. A menu opened before the page's
 * script has run, or with no script, keeps the browser's own choice of focus. The attribute goes
 * when the component unmounts, so focus follows the current row when it changes.
 *
 * It also keeps the focus ring off a row focused by a mouse press or a tap. Safari matches
 * `:focus-visible` on the row the browser focuses in a popover whatever opened it, because a
 * press doesn't focus the button first. A press on the trigger (a click with a nonzero
 * `detail`; Enter and screen readers send zero) sets `data-pointer` on the panel as the popover
 * opens. The first key press in the panel, or closing it, removes it, so the ring shows again.
 *
 * @summary the current menu row, which a menu focuses on open
 */
export function OpenFocus() {
  return (
    <span
      hidden
      ref={(marker) => {
        const target = marker?.parentElement?.querySelector<HTMLElement>('a, button')
        const panel = marker?.closest<HTMLElement>('[popover]')
        if (!target) return
        target.setAttribute('autofocus', '')
        if (!panel) return () => target.removeAttribute('autofocus')

        let pressed = false
        const press = (event: MouseEvent) => {
          const trigger = (event.target as Element | null)?.closest('[popovertarget]')
          if (trigger?.getAttribute('popovertarget') === panel.id) pressed = event.detail > 0
        }
        const toggle = (event: Event) => {
          panel.toggleAttribute(
            'data-pointer',
            (event as ToggleEvent).newState === 'open' && pressed,
          )
          pressed = false
        }
        const key = () => panel.removeAttribute('data-pointer')
        document.addEventListener('click', press, true)
        panel.addEventListener('beforetoggle', toggle)
        panel.addEventListener('keydown', key, true)
        return () => {
          document.removeEventListener('click', press, true)
          panel.removeEventListener('beforetoggle', toggle)
          panel.removeEventListener('keydown', key, true)
          target.removeAttribute('autofocus')
          panel.removeAttribute('data-pointer')
        }
      }}
    />
  )
}
