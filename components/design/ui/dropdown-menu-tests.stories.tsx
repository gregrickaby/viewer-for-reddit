import { useState } from 'react'
import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { TIME_RANGE_OPTIONS } from '@/components/design/story/feed-sorts'
import { expectDropdownPanel, menuIn, openMenu } from '@/components/design/story/menu-play'
import { MenuStage } from '@/components/design/story/menu-stage'
import { pressKey, pressKeys } from '@/components/design/story/play'
import { SortMenu, ViewMenu } from '@/components/design/ui/dropdown-menu'
import { Menu, MenuItem } from '@/components/design/ui/menu'
import type { TimeRange } from '@/lib/url-state'

const meta = preview.meta({
  title: 'Tests/Dropdown menu',
  tags: ['!dev', '!autodocs', '!manifest', 'webkit'],
  component: SortMenu,
  parameters: { layout: 'fullscreen' },
})

const OPTIONS = [
  { value: 'top', label: 'Top', icon: 'top' as const, href: '/r/a/comments/1?sort=top' },
  { value: 'new', label: 'New', icon: 'new' as const, href: '/r/a/comments/1?sort=new' },
]

function closed(panel: HTMLElement) {
  return waitFor(() => expect(panel.matches(':popover-open')).toBe(false))
}

/** Opens the menu from the keyboard, with focus on the button first, when the browser can press keys. */
async function openWithEnter(root: HTMLElement) {
  const { panel, trigger } = menuIn(root)
  trigger.focus()
  if (!(await pressKey('Enter'))) return false
  await waitFor(() => expect(panel.matches(':popover-open')).toBe(true))
  return true
}

/**
 * The sort menu opens with a press on the button and with Enter on it, with no script on the
 * page. Escape closes it and puts focus back on the button.
 *
 * @summary the sort menu opens by click and by keyboard, and Escape returns focus
 */
export const SortOpensAndCloses = meta.story({
  name: 'Sort opens and closes',
  render: () => (
    <MenuStage edge="start">
      <SortMenu current="top" id="dt-sort" options={OPTIONS} />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel, trigger } = menuIn(canvasElement)
    await expect(panel.matches(':popover-open')).toBe(false)
    await expectDropdownPanel(canvasElement)
    if (await pressKey('Escape')) {
      await closed(panel)
      // Safari doesn't hand focus back after a press on the button, only after the keyboard.
      if (navigator.userAgent.includes('Chrome/')) {
        await waitFor(() => expect(document.activeElement).toBe(trigger))
      }
    } else {
      panel.hidePopover()
    }
    if (await openWithEnter(canvasElement)) {
      await expect(panel.contains(document.activeElement)).toBe(true)
      await pressKey('Escape')
      await closed(panel)
      await waitFor(() => expect(document.activeElement).toBe(trigger))
    }
  },
})

/** The view menu opens and closes the same way. */
export const ViewOpensAndCloses = meta.story({
  name: 'View opens and closes',
  render: () => (
    <MenuStage edge="start">
      <ViewMenu cardHref="/?view=card" compactHref="/?view=compact" current="card" id="dt-view" />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel, trigger } = menuIn(canvasElement)
    await openMenu(canvasElement)
    if (await pressKey('Escape')) {
      await closed(panel)
      // Safari doesn't hand focus back after a press on the button, only after the keyboard.
      if (navigator.userAgent.includes('Chrome/')) {
        await waitFor(() => expect(document.activeElement).toBe(trigger))
      }
    } else {
      panel.hidePopover()
    }
    if (await openWithEnter(canvasElement)) {
      await pressKey('Escape')
      await closed(panel)
      await waitFor(() => expect(document.activeElement).toBe(trigger))
    }
  },
})

/**
 * The trigger at the bottom of the screen leaves no room under it, so the menu flips above the
 * button and stays on screen, with no sideways scroll.
 *
 * @summary the dropdown flips above a button at the screen's bottom edge
 */
export const AtTheEdge = meta.story({
  name: 'At the edge',
  render: () => (
    <MenuStage edge="bottom">
      <SortMenu current="top" id="dt-edge" options={OPTIONS} />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const stage = canvasElement.firstElementChild as HTMLElement
    stage.style.minHeight = `${window.innerHeight}px`
    try {
      await expectDropdownPanel(canvasElement, { atStart: false })
    } finally {
      stage.style.minHeight = ''
      menuIn(canvasElement).panel.hidePopover()
    }
  },
})

/** The row marked as the current choice in an open panel. */
function currentRow(panel: HTMLElement) {
  return panel.querySelector<HTMLElement>('[aria-current="true"]')!
}

/** True when the row draws the focus ring. */
function hasRing(row: HTMLElement) {
  return getComputedStyle(row).outlineStyle !== 'none'
}

/** Opens the menu with Enter and waits until focus is on the panel's current row. */
async function expectFocusOnCurrent(root: HTMLElement, index = 0) {
  const { panel, trigger } = menuIn(root, index)
  trigger.focus()
  const scrolled = window.scrollY
  if (!(await pressKey('Enter'))) return
  await waitFor(() => expect(panel.matches(':popover-open')).toBe(true))
  await waitFor(() => expect(document.activeElement).toBe(currentRow(panel)))
  await expect(hasRing(currentRow(panel))).toBe(true)
  await expect(window.scrollY).toBe(scrolled)
  await pressKey('Escape')
  await closed(panel)
  await waitFor(() => expect(document.activeElement).toBe(trigger))
}

/** Opened with the mouse, focus is on the current row but it wears no ring. */
async function expectNoRingOnMouseOpen(root: HTMLElement) {
  const { panel } = await openMenu(root)
  await waitFor(() => expect(document.activeElement).toBe(currentRow(panel)))
  await expect(hasRing(currentRow(panel))).toBe(false)
  await pressKey('Escape')
  await closed(panel)
}

/**
 * Opened by keyboard, focus goes to the current row, not the first: New in the sort menu, and
 * Today in the time range menu. Escape puts focus back on the button.
 *
 * @summary a dropdown opens with focus on its current row
 */
export const FocusOnCurrentRow = meta.story({
  name: 'Focus on the current row',
  render: () => (
    <MenuStage edge="start">
      <SortMenu current="new" id="dt-focus-sort" options={OPTIONS} />
      <SortMenu current="day" id="dt-focus-range" options={TIME_RANGE_OPTIONS} variant="feed" />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    await expectFocusOnCurrent(canvasElement, 0)
    await expectFocusOnCurrent(canvasElement, 1)
  },
})

/**
 * Opened with the mouse, focus is on the current row and it draws no ring. Safari matches
 * `:focus-visible` there, so `OpenFocus` keeps the ring off until a key is pressed.
 *
 * @summary a dropdown opened by mouse draws no ring on its current row
 */
export const NoRingOnMouseOpen = meta.story({
  name: 'No ring on mouse open',
  render: () => (
    <MenuStage edge="start">
      <SortMenu current="new" id="dt-focus-mouse" options={OPTIONS} />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    await expectNoRingOnMouseOpen(canvasElement)
  },
})

/** After a mouse open, a key press brings the ring back on the current row. */
export const RingReturnsOnKeyPress = meta.story({
  name: 'Ring returns on a key press',
  render: () => (
    <MenuStage edge="start">
      <SortMenu current="new" id="dt-focus-key" options={OPTIONS} />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    const current = currentRow(panel)
    await waitFor(() => expect(document.activeElement).toBe(current))
    await expect(hasRing(current)).toBe(false)
    await pressKey('Shift')
    await expect(hasRing(current)).toBe(true)
    await pressKey('Escape')
    await closed(panel)
  },
})

/**
 * After a mouse open, Tab moves to the next row and it draws the ring, and Shift+Tab comes back
 * to the current row with the ring. Option+Tab stands in for Tab, because Safari's Tab skips
 * links by default.
 */
export const RingFollowsTab = meta.story({
  name: 'Ring follows Tab',
  render: () => (
    <MenuStage edge="start">
      <SortMenu current="day" id="dt-focus-tab" options={TIME_RANGE_OPTIONS} variant="feed" />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    const current = currentRow(panel)
    await waitFor(() => expect(document.activeElement).toBe(current))
    await expect(hasRing(current)).toBe(false)
    // Only Safari's Tab skips links, so only WebKit needs Option held.
    const chromium = navigator.userAgent.includes('Chrome/')
    await pressKeys(chromium ? '{Tab}' : '{Alt>}{Tab}{/Alt}')
    await waitFor(() => expect(document.activeElement).toHaveTextContent('This Week'))
    await expect(hasRing(document.activeElement as HTMLElement)).toBe(true)
    await pressKeys(chromium ? '{Shift>}{Tab}{/Shift}' : '{Alt>}{Shift>}{Tab}{/Shift}{/Alt}')
    await waitFor(() => expect(document.activeElement).toBe(current))
    await expect(hasRing(current)).toBe(true)
    await pressKey('Escape')
    await closed(panel)
  },
})

/** A row that is on but is a toggle, such as Following, gets no focus on open. */
export const ToggleRowKeepsBrowserFocus = meta.story({
  name: 'Toggle row keeps the browser focus',
  render: () => (
    <MenuStage edge="start">
      <Menu id="dt-focus-toggle" title="Options" triggerLabel="More">
        <MenuItem icon="share" onClick={() => {}}>
          Share
        </MenuItem>
        <MenuItem icon="saved" on onClick={() => {}}>
          Following
        </MenuItem>
      </Menu>
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel, trigger } = menuIn(canvasElement)
    await expect(panel.querySelector('[autofocus]')).toBeNull()
    trigger.focus()
    if (!(await pressKey('Enter'))) return
    await waitFor(() => expect(panel.matches(':popover-open')).toBe(true))
    await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true))
    await expect(document.activeElement).not.toBe(panel.querySelector('[aria-pressed="true"]'))
  },
})

/** A mouse open, a close, then a keyboard open: the ring shows on the current row. */
export const RingAfterMouseOpenThenKeyboard = meta.story({
  name: 'Ring on keyboard open after a mouse open',
  render: () => (
    <MenuStage edge="start">
      <SortMenu current="new" id="dt-focus-both" options={OPTIONS} />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    await expectNoRingOnMouseOpen(canvasElement)
    await expectFocusOnCurrent(canvasElement)
  },
})

function Changing() {
  const [current, setCurrent] = useState<TimeRange>('hour')
  return (
    <MenuStage edge="start">
      <SortMenu
        current={current}
        id="dt-focus-change"
        options={TIME_RANGE_OPTIONS}
        variant="feed"
      />
      <button onClick={() => setCurrent('week')} type="button">
        Pick This Week
      </button>
    </MenuStage>
  )
}

/**
 * The current row changes without the menu remounting, as after a client navigation. The next
 * open puts focus on the new current row, not the one it had.
 *
 * @summary focus follows the current row when it changes
 */
export const FocusFollowsCurrentRow = meta.story({
  name: 'Focus follows the current row',
  render: () => <Changing />,
  play: async ({ canvasElement }) => {
    await expectFocusOnCurrent(canvasElement)
    const pick = [...canvasElement.querySelectorAll('button')].find(
      (button) => button.textContent === 'Pick This Week',
    )!
    pick.click()
    await waitFor(() =>
      expect(currentRow(menuIn(canvasElement).panel)).toHaveTextContent('This Week'),
    )
    await expectFocusOnCurrent(canvasElement)
  },
})

/** A menu with no current row still opens with focus inside its panel. */
export const FocusWithNoCurrentRow = meta.story({
  name: 'Focus with no current row',
  render: () => (
    <MenuStage edge="start">
      <Menu id="dt-focus-none" title="Options" triggerLabel="More">
        <MenuItem icon="share" onClick={() => {}}>
          Share
        </MenuItem>
        <MenuItem icon="saved" onClick={() => {}}>
          Save
        </MenuItem>
      </Menu>
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel, trigger } = menuIn(canvasElement)
    trigger.focus()
    if (!(await pressKey('Enter'))) return
    await waitFor(() => expect(panel.matches(':popover-open')).toBe(true))
    await expect(panel.querySelector('[autofocus]')).toBeNull()
    await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true))
  },
})
