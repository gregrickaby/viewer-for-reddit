import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { SortMenu, ViewMenu } from '@/components/design/dropdown-menu'
import { expectDropdownPanel, menuIn, openMenu } from '@/components/design/story/menu-play'
import { MenuStage } from '@/components/design/story/menu-stage'
import { pressKey } from '@/components/design/story/play'

const meta = preview.meta({
  title: 'Tests/Dropdown menu',
  tags: ['!dev', '!autodocs', '!manifest'],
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
