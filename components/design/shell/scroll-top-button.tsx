import type { MouseEventHandler } from 'react'

import { Icon } from '@/components/design/ui/icon'

import styles from './scroll-top-button.module.css'

/**
 * A round button with an up arrow for returning to the top of the page. The page places it and
 * scrolls; it only shows or hides itself.
 *
 * @summary a round scroll to top button that shows or hides itself
 */
export function ScrollTopButton({
  onClick,
  shown,
}: {
  /** Runs when the button is pressed. */
  onClick: MouseEventHandler<HTMLButtonElement>
  /** Whether the button is shown and in the tab order. */
  shown: boolean
}) {
  return (
    <button
      aria-label="Scroll to top"
      className={styles.button}
      data-shown={shown}
      inert={!shown}
      onClick={onClick}
      type="button"
    >
      <Icon name="up" size={20} />
    </button>
  )
}
