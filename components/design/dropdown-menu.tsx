import type { ReactNode } from 'react'

import { Icon, type IconName } from '@/components/design/icon'
import { MenuItem, MenuList } from '@/components/design/menu'
import { MenuPanel, type MenuPanelName } from '@/components/design/menu-panel'

import styles from './dropdown-menu.module.css'

type DropdownProps = MenuPanelName & {
  /** The panel's id, which the trigger points at. It must be unique on the whole page. */
  id: string
  /** The trigger's accessible name, such as `Sort by Top`. */
  triggerLabel: string
  /** What the trigger shows before the caret: the current choice's name or icon. */
  trigger: ReactNode
  /** The rows, as `MenuItem`s. */
  children: ReactNode
}

/**
 * The trigger and panel `SortMenu` and `ViewMenu` share. The trigger is a plain button that the
 * browser links to the panel with `popovertarget`, so it opens without script. The panel is the
 * `dropdown` placement: a small menu under the button at every width. It holds links, so it is
 * navigation, not an ARIA menu: no `role="menu"`, no `aria-haspopup`.
 */
function Dropdown({ children, id, trigger, triggerLabel, ...name }: DropdownProps) {
  return (
    <>
      <button aria-label={triggerLabel} className={styles.trigger} popoverTarget={id} type="button">
        {trigger}
        <span className={styles.caret}>
          <Icon name="chevron-down" size={16} />
        </span>
      </button>
      <MenuPanel id={id} placement="dropdown" {...name}>
        <MenuList dropdown>{children}</MenuList>
      </MenuPanel>
    </>
  )
}

/** One choice in a sort menu. */
export interface SortOption<Value extends string = string> {
  /** What `current` is set to when this is the sort in use. */
  value: Value
  /** The row's label, and the name on the button while it is current. */
  label: string
  /** Where the row goes. It is never preloaded: it often points at the page it is on. */
  href: string
  /** The row's icon. */
  icon: IconName
}

/**
 * A `Sort by: Top` button that opens a short list of sort links. The label sits before the
 * button, which shows the current choice and a caret and is named `Sort by Top`. The panel has
 * no visible title and is named `Sort by`. The current row is gray with `aria-current`. Rows
 * aren't preloaded.
 *
 * @summary a Sort by label and a button that opens a small list of sort links
 */
export function SortMenu<Value extends string>({
  current,
  id,
  options,
}: {
  /** The `value` of the sort in use: one of the options' values. */
  current: NoInfer<Value>
  /** The panel's id, which the trigger points at. It must be unique on the whole page. */
  id: string
  options: SortOption<Value>[]
}) {
  const name = options.find((option) => option.value === current)!.label
  return (
    <span className={styles.group}>
      <span className={styles.label}>Sort by:</span>
      <Dropdown
        id={id}
        label="Sort by"
        trigger={<span className={styles.current}>{name}</span>}
        triggerLabel={`Sort by ${name}`}
      >
        {options.map((option) => (
          <MenuItem
            href={option.href}
            icon={option.icon}
            key={option.value}
            on={option.value === current}
            prefetch={false}
          >
            {option.label}
          </MenuItem>
        ))}
      </Dropdown>
    </span>
  )
}

/**
 * A button with the current view's icon and a caret, named `View: Card`, that opens a list of
 * the two views. The panel is titled View. The Card row has a filled icon while it is current.
 * Rows aren't preloaded.
 *
 * @summary an icon button that opens a small list to pick the card or compact view
 */
export function ViewMenu({
  cardHref,
  compactHref,
  current,
  id,
}: {
  /** The view in use. */
  current: 'card' | 'compact'
  /** The panel's id, which the trigger points at. It must be unique on the whole page. */
  id: string
  cardHref: string
  compactHref: string
}) {
  const card = current === 'card'
  return (
    <Dropdown
      id={id}
      title="View"
      trigger={<Icon name={card ? 'card' : 'compact'} size={16} />}
      triggerLabel={`View: ${card ? 'Card' : 'Compact'}`}
    >
      <MenuItem href={cardHref} icon={card ? 'card-filled' : 'card'} on={card} prefetch={false}>
        Card
      </MenuItem>
      <MenuItem href={compactHref} icon="compact" on={!card} prefetch={false}>
        Compact
      </MenuItem>
    </Dropdown>
  )
}
