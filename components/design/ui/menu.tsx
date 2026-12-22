import type { Route } from 'next'
import Link from 'next/link'
import type { FormEventHandler, ReactNode } from 'react'

import { Action } from '@/components/design/ui/action'
import { Icon, type IconName } from '@/components/design/ui/icon'
import { MenuPanel } from '@/components/design/ui/menu-panel'
import { OpenFocus } from '@/components/design/ui/open-focus'

import styles from './menu.module.css'
import scroll from './scroller.module.css'

interface MenuProps {
  /**
   * The panel's id, which the trigger points at. It must be unique on the whole page, across
   * pages of a feed, so build it from the thing the menu belongs to, such as `post-menu-abc123`.
   */
  id: string
  /** The panel's title, such as `Options`. It names the panel for screen readers. */
  title: string
  /** The trigger's accessible name, such as `More`. */
  triggerLabel: string
  /**
   * The id of text on the page that follows `triggerLabel` in the trigger's accessible name, so
   * that triggers that look alike are told apart, such as a post's title.
   */
  triggerAbout?: string
  /** The trigger's icon. */
  triggerIcon?: IconName
  /** Text drawn next to the trigger's icon, for a trigger that isn't an icon alone. */
  triggerText?: string
  /** Filled gray on a post, plain on a comment, as for `Action`. */
  triggerPlace?: 'post' | 'comment'
  /** The rows, as `MenuItem`s. */
  children: ReactNode
}

/**
 * A button that opens a panel of rows, with no script: the button and the panel are linked by
 * the browser's popover support, which also closes the panel on Escape and on a tap outside it,
 * and puts focus back on the button. Under 768px the panel is a sheet at the bottom of the
 * screen over a dimmed page, with a title, a round close button and a line under them, and
 * scrolls inside when it is too tall. From 768px it is a small menu under the button, ending at
 * the button's end edge, flipped or shifted to stay on screen. A browser without anchor
 * positioning keeps the sheet at every width.
 *
 * Focus: opening runs the browser's own focusing steps, so focus moves into the panel with no
 * script. A choice row that is `on` (see `MenuItem`'s `choice`) gets focus instead, once the page
 * has loaded. Escape and the close button put focus back on the button. A Tab past the last row
 * leaves the panel: a non-modal popover can't hold focus without script.
 *
 * It is a labelled dialog holding a list of links and buttons, not an ARIA menu, so it makes no
 * promise of arrow-key navigation: Tab moves between the rows.
 *
 * It renders the trigger and then the panel, side by side, so the parent places both.
 *
 * @summary a button that opens a bottom sheet on phones and a small menu from 768px
 */
export function Menu({
  children,
  id,
  title,
  triggerAbout,
  triggerIcon = 'more',
  triggerLabel,
  triggerPlace = 'comment',
  triggerText,
}: MenuProps) {
  const triggerId = triggerAbout ? `${id}-trigger` : undefined
  return (
    <>
      <Action
        aria-label={triggerLabel}
        aria-labelledby={triggerId ? `${triggerId} ${triggerAbout}` : undefined}
        icon={triggerIcon}
        id={triggerId}
        label={triggerText}
        place={triggerPlace}
        popoverTarget={id}
      />
      <MenuPanel id={id} placement="anchored" title={title}>
        <MenuList>{children}</MenuList>
      </MenuPanel>
    </>
  )
}

/**
 * The list of rows inside a panel. A `dropdown` list keeps the anchored menu's tight rows, 40px
 * and 44px on touch, at every width.
 *
 * @summary the list of rows in a menu panel
 */
export function MenuList({
  children,
  dropdown = false,
  thinScrollbar = false,
}: {
  children: ReactNode
  dropdown?: boolean
  /** Gives a long list the sidebar's thin scrollbar. */
  thinScrollbar?: boolean
}) {
  const className = [styles.list, dropdown && styles.dropdownList, thinScrollbar && scroll.scroller]
    .filter(Boolean)
    .join(' ')
  return (
    <ul className={className} role="list">
      {children}
    </ul>
  )
}

interface MenuItemBaseProps {
  /** The row's icon. Leave it out for a text-only row, whose label starts at the row's padding. */
  icon?: IconName
  /**
   * A picture in place of the icon, such as an `Avatar`, for a row like View profile. It keeps
   * its own size, and takes the icon's place when both are given.
   */
  media?: ReactNode
  /** A second line under the label, small and gray, such as `u/name` under View profile. */
  description?: string
  /** The row's label. */
  children: ReactNode
  /** Marks the row as the current choice: a gray row, with `aria-pressed` on a button or `aria-current` on a link. */
  on?: boolean
  /**
   * The row is one of a set of choices, such as a sort or a view, and not a toggle such as
   * Following. While it is `on`, the menu opens with focus on it.
   */
  choice?: boolean
  /** Shows the row only under 768px, such as Share on a comment's menu. */
  phoneOnly?: boolean
}

interface MenuItemLinkProps extends MenuItemBaseProps {
  /**
   * Makes the row a link. An address on the same site is a `Link`; one starting with `http`
   * opens in a new tab.
   */
  href: string
  /** `false` stops Next preloading the link, for a row that points at the page it is on. */
  prefetch?: false
  /** `false` leaves the page where it is, for a row that changes what's beside the menu. */
  scroll?: false
  /** Goes inside the row's link, such as an island that marks it while its navigation is pending. */
  hint?: ReactNode
  action?: undefined
  fields?: undefined
  onSubmit?: undefined
  onClick?: undefined
  disabled?: undefined
  pending?: undefined
}

interface MenuItemActionProps extends MenuItemBaseProps {
  href?: undefined
  prefetch?: undefined
  scroll?: undefined
  /**
   * Makes the row a submit button in a form with this action, a Server Action or an address, so
   * it works without script.
   */
  action: string | ((formData: FormData) => void | Promise<void>)
  /** Hidden inputs for the form. */
  fields?: ReactNode
  /** The form's submit handler, for a client island that runs the action itself. */
  onSubmit?: FormEventHandler<HTMLFormElement>
  onClick?: undefined
  /** Grays the row and stops it from being pressed. */
  disabled?: boolean
  /**
   * The row's work is running. The row stays in the tab order, reads as busy and dimmed, and
   * ignores presses, Enter and Space included.
   */
  pending?: boolean
}

interface MenuItemClickProps extends MenuItemBaseProps {
  href?: undefined
  prefetch?: undefined
  scroll?: undefined
  action?: undefined
  fields?: undefined
  onSubmit?: undefined
  /** A plain button's press handler, for a client island that wraps the menu. */
  onClick: () => void
  disabled?: boolean
  pending?: boolean
}

/**
 * A line between groups of rows in a `MenuList`: a list item holding a horizontal rule, which
 * screen readers announce as a separator. A list item with its own role would break the list.
 *
 * @summary a line between groups of menu rows
 */
export function MenuDivider() {
  return (
    <li className={styles.row}>
      <hr className={styles.divider} />
    </li>
  )
}

type MenuItemProps = MenuItemLinkProps | MenuItemActionProps | MenuItemClickProps

/**
 * One row of a `Menu`: an icon and a label, as a link, a button, or a submit button in its own
 * form. A row is at least 44px tall on a phone.
 *
 * @summary a row of icon and label for a menu
 */
export function MenuItem(props: MenuItemProps) {
  const {
    children,
    choice = false,
    description,
    icon,
    media,
    on = false,
    phoneOnly = false,
  } = props
  const lead = media ? (
    <span className={styles.media}>{media}</span>
  ) : (
    icon && (
      <span className={styles.icon}>
        <Icon name={icon} size={20} />
      </span>
    )
  )
  const content = (
    <>
      {lead}
      <span className={styles.label}>
        {children}
        {description && <span className={styles.description}>{description}</span>}
      </span>
    </>
  )
  const className = `${styles.item}${on ? ` ${styles.on}` : ''}`
  const rowClass = phoneOnly ? `${styles.row} ${styles.phoneOnly}` : styles.row

  if (props.href !== undefined) {
    const { href, hint, prefetch, scroll } = props
    return (
      <li className={rowClass}>
        {/^https?:\/\//.test(href) ? (
          <a
            aria-current={on ? 'true' : undefined}
            className={className}
            href={href}
            rel="noopener noreferrer"
            target="_blank"
          >
            {content}
          </a>
        ) : (
          <Link
            aria-current={on ? 'true' : undefined}
            className={className}
            href={href as Route}
            prefetch={prefetch}
            scroll={scroll}
          >
            {content}
            {hint}
          </Link>
        )}
        {on && choice && <OpenFocus />}
      </li>
    )
  }

  const { action, disabled = false, fields, onClick, onSubmit, pending = false } = props
  const button = (
    <button
      aria-busy={pending || undefined}
      aria-disabled={pending || undefined}
      aria-pressed={on || undefined}
      className={`${className}${pending ? ` ${styles.pending}` : ''}`}
      disabled={disabled}
      onClick={pending ? undefined : onClick}
      type={action === undefined || pending ? 'button' : 'submit'}
    >
      {content}
    </button>
  )
  return (
    <li className={rowClass}>
      {action === undefined ? (
        button
      ) : (
        <form
          action={action}
          className={styles.form}
          method={typeof action === 'string' ? 'post' : undefined}
          onSubmit={onSubmit}
        >
          {fields}
          {button}
        </form>
      )}
      {on && choice && <OpenFocus />}
    </li>
  )
}
