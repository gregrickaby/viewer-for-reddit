import type { ReactNode } from 'react'

import { Button } from '@/components/design/button'
import { MenuPanel, MenuPanelFooter, MenuPanelText } from '@/components/design/menu-panel'

interface ConfirmPanelProps {
  /** The panel's id, which the trigger points at. It must be unique on the whole page. */
  id: string
  /** The question, such as `Leave r/PugLife?`. It names the panel for screen readers. */
  title: string
  /** A line under the title, such as `This can't be undone.`. */
  body?: string
  /**
   * The confirming control, which the page supplies: its own form and submit button, so the work
   * runs without script. Cancel sits before it.
   */
  confirm: ReactNode
}

/**
 * The panel that asks before something that is hard to take back, such as leaving a community or
 * deleting a custom feed. It is a `MenuPanel`, so it is a sheet at the bottom of the screen under
 * 768px and a panel in the middle of the screen from 768px, over a dimmed page. Cancel, Escape
 * and a tap outside close it and put focus back on the button that opened it, with no script.
 *
 * It renders the panel only: the trigger is a button with `popoverTarget` set to `id`.
 *
 * @summary the panel that asks before leaving or deleting
 */
export function ConfirmPanel({ body, confirm, id, title }: ConfirmPanelProps) {
  return (
    <MenuPanel id={id} placement="centered" title={title}>
      {body ? <MenuPanelText>{` ${body}`}</MenuPanelText> : null}
      <MenuPanelFooter>
        <Button popoverTarget={id} popoverTargetAction="hide" variant="secondary">
          Cancel
        </Button>
        {confirm}
      </MenuPanelFooter>
    </MenuPanel>
  )
}
