import type { ReactNode } from 'react'

import { Icon } from '@/components/design/icon'

import styles from './menu-panel.module.css'

interface MenuPanelProps {
  /** The panel's id, which its trigger points at. It must be unique on the whole page. */
  id: string
  /** The panel's title. It names the panel for screen readers. */
  title: string
  /**
   * `anchored` is a small menu under its button from 768px; `centered` is a panel in the middle
   * of the screen from 768px. Under 768px both are the sheet at the bottom.
   */
  placement: 'anchored' | 'centered'
  /** What sits under the title: a list of rows, or a form. */
  children: ReactNode
}

/**
 * The panel `Menu` and `ReportPanel` share: a `dialog` popover that the browser opens from a
 * button with no script, closes on Escape and on a tap outside, and puts focus back after. Under
 * 768px it is a sheet at the bottom of the screen over a dimmed page, with a title, a round
 * close button and a line under them.
 *
 * The panel carries `data-sheet`, set to its placement. While the panel is open, that locks the
 * page's scroll (`app/styles/base.css`): at every width for `centered`, and under 768px for
 * `anchored`. The sheet is the panel's first child, focusable with `tabindex=-1` and no outline,
 * so a tap in Safari leaves no ring on the close button. The scrim is a real button that closes
 * the panel and takes taps on the dimmed page.
 *
 * The trigger is the parent's: a button with `popoverTarget` set to `id`.
 *
 * @summary the popover sheet behind the menu and the report panel
 */
export function MenuPanel({ children, id, placement, title }: MenuPanelProps) {
  const titleId = `${id}-title`
  return (
    <dialog
      aria-labelledby={titleId}
      className={`${styles.panel} ${styles[placement]}`}
      data-sheet={placement}
      id={id}
      popover="auto"
    >
      <div className={styles.sheet} tabIndex={-1}>
        <div className={styles.head}>
          <span className={styles.title} id={titleId}>
            {title}
          </span>
          <button
            aria-label="Close"
            className={styles.close}
            popoverTarget={id}
            popoverTargetAction="hide"
            type="button"
          >
            <Icon name="close" size={20} />
          </button>
        </div>
        {children}
      </div>
      <button
        aria-hidden="true"
        className={styles.scrim}
        popoverTarget={id}
        popoverTargetAction="hide"
        tabIndex={-1}
        type="button"
      />
    </dialog>
  )
}

/**
 * A short paragraph of text in a panel, lined up with the title. A status or alert role can be
 * set on it.
 *
 * @summary a paragraph in a menu panel
 */
export function MenuPanelText({
  children,
  role,
}: {
  children?: ReactNode
  /** `status` for a message the reader should hear when it appears, `alert` for a failure. */
  role?: 'alert' | 'status'
}) {
  return (
    <p className={styles.text} role={role}>
      {children}
    </p>
  )
}

/**
 * The row of buttons at the foot of a panel, at the end edge, clear of the home bar. It stays
 * put when the content above it scrolls.
 *
 * @summary the button row of a menu panel
 */
export function MenuPanelFooter({ children }: { children: ReactNode }) {
  return <div className={styles.footer}>{children}</div>
}
