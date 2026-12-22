import type { ReactNode } from 'react'

import type { IconName } from '@/components/design/ui/icon'
import { MenuItem } from '@/components/design/ui/menu'

/** What a row does: a link, a button that submits a form with an action, or a button with a handler. */
export type MenuRowAction =
  | { href: string }
  | {
      /** A Server Action or an address for the row's form, so it works without script. */
      action: string | ((formData: FormData) => void | Promise<void>)
      /** Hidden inputs for the form. */
      fields?: ReactNode
      /** Grays the row and stops it from being pressed. */
      disabled?: boolean
      /** The row's work is running: it reads as busy and ignores presses. */
      pending?: boolean
    }
  | {
      /** For a row that needs the browser, such as Copy as Markdown writing to the clipboard. */
      onClick: () => void
      disabled?: boolean
      pending?: boolean
    }

/** One row of a post or comment menu, as the link or the button its `MenuRowAction` describes. */
export function MenuRow({
  children,
  icon,
  on = false,
  phoneOnly,
  row,
}: {
  children: string
  icon: IconName
  /** Marks the row as the current choice, as for Following. */
  on?: boolean
  /** Shows the row only under 768px, such as Share on a comment's menu. */
  phoneOnly?: boolean
  row: MenuRowAction
}) {
  if ('href' in row) {
    return (
      <MenuItem href={row.href} icon={icon} on={on} phoneOnly={phoneOnly}>
        {children}
      </MenuItem>
    )
  }
  if ('action' in row) {
    return (
      <MenuItem
        action={row.action}
        disabled={row.disabled}
        fields={row.fields}
        icon={icon}
        on={on}
        pending={row.pending}
        phoneOnly={phoneOnly}
      >
        {children}
      </MenuItem>
    )
  }
  return (
    <MenuItem
      disabled={row.disabled}
      icon={icon}
      on={on}
      onClick={row.onClick}
      pending={row.pending}
      phoneOnly={phoneOnly}
    >
      {children}
    </MenuItem>
  )
}
