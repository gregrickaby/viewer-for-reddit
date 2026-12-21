'use client'

import { setFeedView } from '@/app/actions/settings'
import { Icon } from '@/components/design/icon'
import { MenuDivider, MenuItem, MenuList } from '@/components/design/menu'
import { MenuPanel } from '@/components/design/menu-panel'
import type { FeedView } from '@/lib/settings'

import styles from './feed-options-menu.module.css'
import { useEnhancedForm } from './use-enhanced-form'

/** One link in the sort or time-range group. */
export interface FeedOption {
  label: string
  href: string
  /** Whether it is the choice in use. */
  on: boolean
}

/** Closes the panel if it is open. */
function closePanel(id: string) {
  const panel = document.getElementById(id)
  try {
    if (panel?.matches(':popover-open')) panel.hidePopover()
  } catch {
    // A browser without popovers has no panel to close.
  }
}

/**
 * The "Feed options" button of a profile: one panel with the sorts, Top's time range when it
 * applies, and the Card or Compact view. Sorts and ranges are links, so they work without
 * JavaScript; each view row posts a plain form to the Server Action, which runs in a transition
 * once the page has hydrated. A list with no sort gets the View button alone.
 */
export function FeedOptionsMenu({
  id,
  ranges,
  sorts,
  view,
}: {
  /** The panel's id, unique on the page. */
  id: string
  /** Top's time ranges, or null when the sort in use has none. */
  ranges: FeedOption[] | null
  /** Null where the list has no sort, such as a person's saved items. */
  sorts: FeedOption[] | null
  view: FeedView
}) {
  const { formProps } = useEnhancedForm(setFeedView, {
    optimistic: () => {},
    settled: (result) => {
      if (result.ok) closePanel(id)
    },
  })
  const row = (option: FeedOption) => (
    <MenuItem choice href={option.href} key={option.label} on={option.on} prefetch={false}>
      {option.label}
    </MenuItem>
  )
  const viewRow = (value: FeedView, label: string, icon: 'card' | 'card-filled' | 'compact') => (
    <MenuItem
      action={formProps.action}
      choice
      fields={<input name="view" type="hidden" value={value} />}
      icon={icon}
      on={view === value}
      onSubmit={formProps.onSubmit}
    >
      {label}
    </MenuItem>
  )

  return (
    <>
      <button
        aria-label={sorts ? 'Feed options' : `View: ${view === 'card' ? 'Card' : 'Compact'}`}
        className={styles.trigger}
        popoverTarget={id}
        type="button"
      >
        <Icon name={sorts ? 'all' : view === 'card' ? 'card' : 'compact'} size={16} />
        {sorts ? <span>Feed options</span> : <Icon name="chevron-down" size={16} />}
      </button>
      <MenuPanel id={id} placement="dropdown" title={sorts ? 'Feed options' : 'View'}>
        <MenuList dropdown>
          {sorts ? (
            <>
              {sorts.map(row)}
              {ranges ? (
                <>
                  <MenuDivider />
                  <li className={styles.heading}>Top of</li>
                  {ranges.map(row)}
                </>
              ) : null}
              <MenuDivider />
              <li className={styles.heading}>View</li>
            </>
          ) : null}
          {viewRow('card', 'Card', view === 'card' ? 'card-filled' : 'card')}
          {viewRow('compact', 'Compact', 'compact')}
        </MenuList>
      </MenuPanel>
    </>
  )
}
