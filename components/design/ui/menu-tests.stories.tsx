import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { isAnchored, menuIn, noop, openMenu } from '@/components/design/story/menu-play'
import { MenuStage } from '@/components/design/story/menu-stage'
import { clickAt, pressKey } from '@/components/design/story/play'
import { Menu, MenuItem } from '@/components/design/ui/menu'

const meta = preview.meta({
  title: 'Tests/Menu',
  tags: ['!dev', '!autodocs', '!manifest', 'webkit'],
  component: Menu,
  parameters: { layout: 'fullscreen' },
})

function rows() {
  return (
    <>
      <MenuItem icon="notifications" onClick={noop}>
        Follow post
      </MenuItem>
      <MenuItem icon="hide" onClick={noop}>
        Hide
      </MenuItem>
      <MenuItem icon="report" onClick={noop}>
        Report
      </MenuItem>
    </>
  )
}

/** Opens the menu as a keyboard reader does, with focus on the button first, so the browser can hand it back. */
async function openFromKeyboard(root: HTMLElement) {
  menuIn(root).trigger.focus()
  return openMenu(root)
}

function closed(panel: HTMLElement) {
  return waitFor(() => expect(panel.matches(':popover-open')).toBe(false))
}

/**
 * Opens with a press on the button and no script on the page, so it is the browser doing it.
 * Escape and the close button close it and put focus back on the button. A tap outside closes it
 * on a menu and leaves focus where the tap put it; the phone sheet's scrim is a button, so a tap
 * there puts focus back. The close button is on the phone sheet only.
 *
 * @summary the menu opens and closes, and focus returns to the button
 */
export const OpensAndCloses = meta.story({
  name: 'Opens and closes',
  render: () => (
    <MenuStage>
      <Menu id="mt-story-1" title="Options" triggerLabel="More">
        {rows()}
      </Menu>
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel, trigger } = menuIn(canvasElement)
    await expect(panel.matches(':popover-open')).toBe(false)
    await expect(panel).not.toBeVisible()

    // From a fresh page, so no earlier key press has made focus rings the habit.
    const clickable = navigator.userAgent.includes('Chrome/')
    if (clickable) {
      await openMenu(canvasElement)
      await expect(panel.contains(document.activeElement)).toBe(true)
      await expect(document.activeElement?.matches(':focus-visible')).toBe(false)
      await pressKey('Escape')
      await closed(panel)
    }

    // Enter on the focused button opens it, as the browser does with no script, and focus moves in.
    trigger.focus()
    if (await pressKey('Enter')) {
      await waitFor(() => expect(panel.matches(':popover-open')).toBe(true))
      await expect(panel.contains(document.activeElement)).toBe(true)
      await expect(document.activeElement?.matches('[aria-hidden="true"]')).toBe(false)
      const sheet = panel.querySelector<HTMLElement>('[tabindex="-1"]')!
      // Safari focuses the sheet (no ring); Chromium goes on to the first button.
      const first = document.activeElement!
      const controls = [
        ...panel.querySelectorAll<HTMLElement>('button[aria-label="Close"], li :is(a, button)'),
      ]
      const shown = controls.filter((control) => control.getClientRects().length > 0)
      await expect([sheet, shown[0]]).toContain(first)
      // Opened from the keyboard, a button that took focus shows its ring.
      if (first !== sheet) await expect(first.matches(':focus-visible')).toBe(true)
      // Opening put focus inside the panel, never on the scrim. Real Tab presses then
      // visit every control in order. What is left to the browser is that a Tab past the last
      // row leaves the panel for the page behind it, which a non-modal popover can't prevent.
      // Safari's Tab skips buttons unless the reader turned that on, so only Chromium walks the rows.
      const walk = navigator.userAgent.includes('Chrome/')
      const visited: Element[] = first === sheet ? [] : [first]
      for (let index = visited.length; walk && index < shown.length; index++) {
        await pressKey('Tab')
        visited.push(document.activeElement!)
      }
      if (walk) {
        const name = (el: Element) => el.getAttribute('aria-label') ?? el.textContent
        await expect(visited.map(name)).toEqual(shown.map(name))
        await expect(visited.some((el) => el.matches('[aria-hidden="true"]'))).toBe(false)
      }
      await pressKey('Escape')
      await closed(panel)
      await waitFor(() => expect(document.activeElement).toBe(trigger))
    }

    await openFromKeyboard(canvasElement)
    const close = panel.querySelector<HTMLElement>('button[aria-label="Close"]')!
    if (!isAnchored()) {
      close.click()
      await closed(panel)
      // Safari leaves focus on the page's body when a script closes a sheet whose focus was on the sheet.
      if (navigator.userAgent.includes('Chrome/')) {
        await waitFor(() => expect(document.activeElement).toBe(trigger))
      }
    }

    await openFromKeyboard(canvasElement)
    // A tap at the page's top is on the scrim of a sheet and outside a menu.
    // Focus stays where the tap put it: a tap outside moves focus to what it tapped.
    if (await clickAt(window.innerWidth - 4, 4)) {
      await closed(panel)
      // The phone's scrim is a button inside the panel, so closing it hands focus back.
      if (!isAnchored() && navigator.userAgent.includes('Chrome/')) {
        await expect(document.activeElement).toBe(trigger)
      }
    } else {
      panel.hidePopover()
    }
  },
})

/**
 * The trigger at the bottom right of the screen leaves no room under it, so the menu flips above
 * it. On a phone the sheet is the same either way.
 *
 * @summary the menu stays on screen when its button is at an edge
 */
export const AtTheEdge = meta.story({
  name: 'At the edge',
  render: () => (
    <MenuStage edge="bottom">
      <Menu id="mt-story-2" title="Options" triggerLabel="More">
        {rows()}
      </Menu>
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const stage = canvasElement.firstElementChild as HTMLElement
    stage.style.minHeight = `${window.innerHeight}px`
    try {
      const { panel, trigger } = await openMenu(canvasElement)
      const rect = panel.querySelector('ul')!.parentElement!.getBoundingClientRect()
      await expect(rect.top).toBeGreaterThanOrEqual(0)
      await expect(rect.bottom).toBeLessThanOrEqual(window.innerHeight)
      await expect(rect.left).toBeGreaterThanOrEqual(0)
      await expect(rect.right).toBeLessThanOrEqual(window.innerWidth)
      if (isAnchored()) {
        await expect(rect.bottom).toBeLessThanOrEqual(trigger.getBoundingClientRect().top + 1)
      }
    } finally {
      stage.style.minHeight = ''
      menuIn(canvasElement).panel.hidePopover()
    }
  },
})

/**
 * The small menu from 768px, where the browser can anchor it, doesn't lock the page behind it. A
 * sheet does: under 768px, and where the browser can't anchor.
 *
 * @summary the page keeps scrolling behind the anchored menu
 */
export const LockOnlyForASheet = meta.story({
  name: 'Locks the page only as a sheet',
  render: () => (
    <>
      <MenuStage>
        <Menu id="mt-story-lock" title="Options" triggerLabel="More">
          {rows()}
        </Menu>
      </MenuStage>
      <div style={{ height: '300vh' }} />
    </>
  ),
  play: async ({ canvasElement }) => {
    const root = document.documentElement
    const { panel } = await openMenu(canvasElement)
    await expect(getComputedStyle(root).overflow).toBe(isAnchored() ? 'visible' : 'hidden')
    panel.hidePopover()
  },
})
