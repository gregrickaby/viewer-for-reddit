import type { ReactNode } from 'react'

import { Icon } from '@/components/design/ui/icon'

import styles from './menu-panel.module.css'

/** A panel has a name: a visible `title`, or a `label` for one with no visible title. */
export type MenuPanelName =
  | {
      /** The panel's title. It names the panel for screen readers. */
      title: string
      label?: undefined
    }
  | {
      title?: undefined
      /**
       * The panel's name when it has no visible title, such as `Sort by`. A browser that can't
       * anchor the panel shows the sheet, where this is the sheet's title.
       */
      label: string
    }

/**
 * `handle` draws a grab handle in place of the title row on the phone sheet, so it needs a
 * `label` for the name and can't go with a visible `title`.
 */
type MenuPanelHandle =
  | { title: string; label?: undefined; handle?: never }
  | {
      title?: undefined
      label: string
      /**
       * Draws a grab handle in place of the title row on the phone sheet. A visually hidden
       * Close button stays for keyboard and screen reader users, and a tap on the dimmed page and
       * Escape still close it. From 768px, where the panel is a small menu, the handle and that
       * button are hidden.
       */
      handle?: true
    }

type MenuPanelProps = MenuPanelHandle & {
  /** The panel's id, which its trigger points at. It must be unique on the whole page. */
  id: string
  /** The id of text in `children` that screen readers read with the panel's name. */
  describedBy?: string
  /**
   * `anchored` is a small menu under its button from 768px; `dropdown` is the same small menu
   * at every width, phones included, opening from the button's start edge; `centered` is a
   * panel in the middle of the screen from 768px. Under 768px `anchored` and `centered` are the
   * sheet at the bottom. A browser that can't anchor shows the sheet for `dropdown` too.
   */
  placement: 'anchored' | 'dropdown' | 'centered'
  /**
   * Opens an `anchored` menu from the button's start edge, not to its end edge. The sheet under
   * 768px is unchanged.
   */
  fromStart?: boolean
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
export function MenuPanel({
  children,
  describedBy,
  fromStart,
  handle,
  id,
  label,
  placement,
  title,
}: MenuPanelProps) {
  const titleId = `${id}-title`
  const shown = title ?? label
  return (
    <dialog
      aria-describedby={describedBy}
      aria-label={title === undefined ? label : undefined}
      aria-labelledby={title === undefined ? undefined : titleId}
      className={`${styles.panel} ${styles[placement]}${fromStart ? ` ${styles.fromStart}` : ''}`}
      data-sheet={placement}
      id={id}
      popover="auto"
      role="dialog"
    >
      <div className={styles.sheet} tabIndex={-1}>
        {handle ? (
          <>
            <div aria-hidden="true" className={styles.grab}>
              <span className={styles.bar} />
            </div>
            <button
              aria-label="Close"
              className={`visually-hidden ${styles.close} ${styles.handleClose}`}
              data-shown-on-focus=""
              popoverTarget={id}
              popoverTargetAction="hide"
              type="button"
            >
              <Icon name="close" size={20} />
            </button>
          </>
        ) : (
          <div className={title === undefined ? `${styles.head} ${styles.untitled}` : styles.head}>
            <span className={styles.title} id={titleId}>
              {shown}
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
        )}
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
