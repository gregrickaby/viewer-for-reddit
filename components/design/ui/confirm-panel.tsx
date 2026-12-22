import type { ReactNode } from 'react'

import { Button } from '@/components/design/ui/button'
import { Icon } from '@/components/design/ui/icon'
import { MenuPanel, MenuPanelFooter, MenuPanelText } from '@/components/design/ui/menu-panel'

import styles from './confirm-panel.module.css'

interface ConfirmPanelProps {
  /** The panel's id, which the trigger points at. It must be unique on the whole page. */
  id: string
  /** The question, such as `Leave r/PugLife?`. It names the panel for screen readers. */
  title: string
  /** A line under the title, such as `This can't be undone.`. It describes the panel. */
  body?: string
  /**
   * The confirming control, which the page supplies: its own form and submit button, so the work
   * runs without script. Cancel sits before it. While the work runs, give the button `aria-busy`
   * and `aria-disabled` and say so in its label.
   */
  confirm: ReactNode
  /** Why the last try failed. It shows under the body and is announced. */
  error?: string | null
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
export function ConfirmPanel({ body, confirm, error, id, title }: ConfirmPanelProps) {
  const bodyId = `${id}-body`
  return (
    <MenuPanel describedBy={body ? bodyId : undefined} id={id} placement="centered" title={title}>
      {body ? (
        <MenuPanelText>
          {' '}
          <span id={bodyId}>{body}</span>
        </MenuPanelText>
      ) : null}
      {error ? (
        <p className={styles.error} role="alert">
          <Icon name="alert" size={20} />
          <span>{error}</span>
        </p>
      ) : null}
      <MenuPanelFooter>
        <Button popoverTarget={id} popoverTargetAction="hide" variant="secondary">
          Cancel
        </Button>
        {confirm}
      </MenuPanelFooter>
    </MenuPanel>
  )
}
