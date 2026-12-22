import type { FormEventHandler, ReactNode } from 'react'

import { Icon, type IconName } from '@/components/design/ui/icon'
import { MenuItem, MenuList } from '@/components/design/ui/menu'
import { MenuPanel, type MenuPanelName } from '@/components/design/ui/menu-panel'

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
  /** Fills the trigger gray while its panel is open, as the home feed's sort buttons do. */
  fillOpen?: boolean
  /** What a click on the trigger is called in analytics: a fixed string, never page text. */
  actionName?: string
}

/**
 * The trigger and panel `SortMenu` and `ViewMenu` share. The trigger is a plain button that the
 * browser links to the panel with `popovertarget`, so it opens without script. The panel is the
 * `dropdown` placement: a small menu under the button at every width. It holds links, so it is
 * navigation, not an ARIA menu: no `role="menu"`, no `aria-haspopup`.
 */
function Dropdown({
  actionName,
  children,
  fillOpen = false,
  id,
  trigger,
  triggerLabel,
  ...name
}: DropdownProps) {
  return (
    <>
      <button
        aria-label={triggerLabel}
        className={fillOpen ? `${styles.trigger} ${styles.fillOpen}` : styles.trigger}
        data-dd-action-name={actionName}
        popoverTarget={id}
        type="button"
      >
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
  /** The row's icon. Give every row of a menu one, or none: mixed rows misalign their labels. */
  icon?: IconName
  /** Goes inside the row's link, such as an island that marks it while its navigation is pending. */
  hint?: ReactNode
}

/**
 * A `Sort by: Top` button that opens a short list of sort links. The label sits before the
 * button, which shows the current choice and a caret and is named `Sort by Top`. The panel has
 * no visible title and is named `Sort by`. The current row is gray with `aria-current`. Rows
 * aren't preloaded, and choosing one leaves the page where it is: the list it sorts is below the
 * menu.
 *
 * The `feed` variant is reddit.com's home feed sort: no `Sort by:` label, a plain button
 * showing the current name and a caret, named `Sort by: Best`, that turns gray while its panel
 * is open, and a panel with a visible `Sort by` title above the rows. A second one beside it
 * holds Top's time range.
 *
 * @summary a Sort by label and a button that opens a small list of sort links
 */
export function SortMenu<Value extends string>({
  current,
  id,
  options,
  variant = 'comment',
}: {
  /** `comment` is the plain button after a `Sort by:` label; `feed` is the button that fills while open, with a titled panel. */
  variant?: 'comment' | 'feed'
  /** The `value` of the sort in use: one of the options' values. */
  current: NoInfer<Value>
  /** The panel's id, which the trigger points at. It must be unique on the whole page. */
  id: string
  /** The choices, in the order listed. */
  options: SortOption<Value>[]
}) {
  const name = options.find((option) => option.value === current)!.label
  if (variant === 'feed') {
    return (
      <Dropdown
        actionName="Sort"
        fillOpen
        id={id}
        title="Sort by"
        trigger={<span className={styles.current}>{name}</span>}
        triggerLabel={`Sort by: ${name}`}
      >
        {options.map((option) => (
          <MenuItem
            choice
            hint={option.hint}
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
    )
  }
  return (
    <span className={styles.group}>
      <span className={styles.label}>Sort by:</span>
      <Dropdown
        actionName="Sort"
        id={id}
        label="Sort by"
        trigger={<span className={styles.current}>{name}</span>}
        triggerLabel={`Sort by ${name}`}
      >
        {options.map((option) => (
          <MenuItem
            choice
            hint={option.hint}
            href={option.href}
            icon={option.icon}
            key={option.value}
            on={option.value === current}
            prefetch={false}
            scroll={false}
          >
            {option.label}
          </MenuItem>
        ))}
      </Dropdown>
    </span>
  )
}

type View = 'card' | 'compact'

type ViewMenuProps = {
  /** The view in use. */
  current: View
  /** The panel's id, which the trigger points at. It must be unique on the whole page. */
  id: string
} & (
  | { cardHref: string; compactHref: string; action?: undefined; onSubmit?: undefined }
  | {
      /** A Server Action or an address that receives the form with the `view` field. */
      action: string | ((formData: FormData) => void | Promise<void>)
      /** The submit handler of each row's form, for a client island that runs the action itself. */
      onSubmit?: FormEventHandler<HTMLFormElement>
      cardHref?: undefined
      compactHref?: undefined
    }
)

/**
 * A button with the current view's icon and a caret, named `View: Card`, that opens a list of
 * the two views. The panel is titled View. The Card row has a filled icon while it is current.
 * Rows aren't preloaded. Give it `cardHref` and `compactHref` and the rows are links. Give it
 * `action` instead and each row is a button in its own form that posts the view as a hidden
 * `view` field (`card` or `compact`), so it works without JavaScript.
 *
 * @summary an icon button that opens a small list to pick the card or compact view
 */
export function ViewMenu(props: ViewMenuProps) {
  const { current, id } = props
  const card = current === 'card'
  const row = (view: View, label: string, icon: IconName) => {
    const on = current === view
    return props.action === undefined ? (
      <MenuItem
        choice
        href={view === 'card' ? props.cardHref : props.compactHref}
        icon={icon}
        on={on}
        prefetch={false}
      >
        {label}
      </MenuItem>
    ) : (
      <MenuItem
        action={props.action}
        choice
        fields={<input name="view" type="hidden" value={view} />}
        icon={icon}
        on={on}
        onSubmit={props.onSubmit}
      >
        {label}
      </MenuItem>
    )
  }
  return (
    <Dropdown
      id={id}
      title="View"
      trigger={<Icon name={card ? 'card' : 'compact'} size={16} />}
      triggerLabel={`View: ${card ? 'Card' : 'Compact'}`}
    >
      {row('card', 'Card', card ? 'card-filled' : 'card')}
      {row('compact', 'Compact', 'compact')}
    </Dropdown>
  )
}
