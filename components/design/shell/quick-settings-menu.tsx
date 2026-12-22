import type { ReactNode } from 'react'

import { Action } from '@/components/design/ui/action'
import { MenuPanel } from '@/components/design/ui/menu-panel'

import styles from './quick-settings-menu.module.css'

interface QuickSettingsMenuProps {
  /**
   * The panel's id, which the gear button points at. It must be unique on the whole page, such
   * as `quick-settings`.
   */
  id: string
  /**
   * The rows: a `ThemeChoice` for the display mode, and each switch a `Switch` in its own form.
   * Without script a press posts the form and the page reloads, which closes the panel; it stays
   * open only when an island handles the submit and calls `preventDefault`. They are slots,
   * because a live row, such as the display mode, is an island.
   */
  children: ReactNode
}

/**
 * A gear button that opens a panel of settings, with no script: the button and the panel are
 * linked by the browser's popover support, which closes the panel on Escape and on a tap
 * outside it, and puts focus back on the button. Under 768px the panel is a sheet at the bottom
 * of the screen titled `Settings`; from 768px it is a small menu under the button.
 *
 * It is `Menu`'s trigger and panel, but not `Menu` itself: `Menu` wraps its children in a list
 * of rows, and a switch in its own form is not a list item. Flipping a switch submits its form.
 * The panel stays open, and focus stays on the switch, only when an island handles the submit
 * and calls `preventDefault`; a plain form post reloads the page and closes it. It makes no promise of arrow-key
 * navigation: Tab moves between the switches. It renders the trigger and then the panel, side by
 * side, so the parent places both.
 *
 * @summary a gear button that opens a panel of settings
 */
export function QuickSettingsMenu({ children, id }: QuickSettingsMenuProps) {
  return (
    <>
      <Action aria-label="Settings" icon="settings" place="header" popoverTarget={id} />
      <MenuPanel id={id} placement="anchored" title="Settings">
        <div className={styles.list}>{children}</div>
      </MenuPanel>
    </>
  )
}
