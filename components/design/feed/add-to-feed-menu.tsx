'use client'

import type { Route } from 'next'
import Link from 'next/link'
import { useId, type FormEventHandler, type ReactNode } from 'react'

import { Button } from '@/components/design/ui/button'
import { MenuList } from '@/components/design/ui/menu'
import { MenuPanel, MenuPanelText } from '@/components/design/ui/menu-panel'

import styles from './add-to-feed-menu.module.css'

interface AddToFeedMenuProps {
  /** The button's visible text. */
  triggerLabel?: string
  /** What is being added, such as `r/pics` or `u/spez`. It names the button and the panel. */
  label: string
  /**
   * One `li` per custom feed the reader can edit, each holding a `Checkbox`, with no form of its
   * own: the `name` and `value` of the pressed one say what to save. Leave it out when `empty`.
   */
  children?: ReactNode
  /**
   * The action of the one form around the rows, a Server Action or an address, so a tick saves
   * without script.
   */
  action?: string | ((formData: FormData) => void | Promise<void>)
  /** Hidden inputs for the form. */
  fields?: ReactNode
  /** The form's submit handler, for a client island that runs the action itself. */
  onSubmit?: FormEventHandler<HTMLFormElement>
  /** The reader has no custom feeds: one line says so in place of the rows. */
  empty?: boolean
  /** Where Manage custom feeds goes. */
  manageHref: string
  /** The button's height: `sm` (32px) beside other actions in a list row. */
  size?: 'default' | 'sm'
}

/**
 * A button that opens a panel of tick rows, one per custom feed, to add a community or a person
 * to. The button and the panel are linked by the browser's popover support, so it opens with no
 * script, and a tick leaves it open. Under 768px the panel is a sheet at the bottom of the screen;
 * from 768px it is a small menu under the button. The rows scroll when there are many, and
 * Manage custom feeds stays under them.
 *
 * It renders the button and then the panel, side by side, so the parent places both. It is a client
 * component only for `useId()`: a Server Action renders each page it appends in its own request,
 * where a server id would restart at the same value and two rows would share one panel.
 *
 * @summary a button that opens tick rows for adding to a custom feed
 */
export function AddToFeedMenu({
  action,
  children,
  empty = false,
  fields,
  label,
  manageHref,
  onSubmit,
  size = 'default',
  triggerLabel = '+ Multi',
}: AddToFeedMenuProps) {
  const id = useId()
  const described = `Add ${label} to a custom feed`
  // The name must hold the visible text, so a label such as "+ Multi" leads it.
  const words = triggerLabel.replace(/^\+\s*/, '').toLowerCase()
  const name = described.toLowerCase().includes(words) ? described : `${triggerLabel}: ${described}`
  return (
    <>
      <Button aria-label={name} popoverTarget={id} size={size} variant="outlined">
        {triggerLabel}
      </Button>
      <MenuPanel id={id} placement="anchored" title={`Add ${label} to`}>
        {empty ? (
          <MenuPanelText>You don&apos;t have any custom feeds yet.</MenuPanelText>
        ) : (
          <form
            action={action}
            className={styles.form}
            method={typeof action === 'string' ? 'post' : undefined}
            onSubmit={onSubmit}
          >
            {fields}
            <MenuList>{children}</MenuList>
          </form>
        )}
        <div className={styles.footer}>
          <Link className={styles.manage} href={manageHref as Route}>
            Manage custom feeds
          </Link>
        </div>
      </MenuPanel>
    </>
  )
}
