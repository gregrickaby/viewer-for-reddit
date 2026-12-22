import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { expectOpenPanel, isAnchored, noop, openMenu } from '@/components/design/story/menu-play'
import { MenuStage } from '@/components/design/story/menu-stage'
import { boxOf, byTheme, expectApprovedLook } from '@/components/design/story/play'
import { Menu, MenuItem } from '@/components/design/ui/menu'

const meta = preview.meta({
  title: 'Molecules/Menu',
  component: Menu,
  parameters: { layout: 'fullscreen' },
})

/** Rows of every kind a menu holds: a button, a submit button in a form, and a link. */
function Rows() {
  return (
    <>
      <MenuItem icon="notifications" onClick={noop}>
        Follow post
      </MenuItem>
      <MenuItem
        action="/hide"
        fields={<input name="id" type="hidden" value="t3_abc123" />}
        icon="hide"
      >
        Hide
      </MenuItem>
      <MenuItem icon="report" onClick={noop}>
        Report
      </MenuItem>
      <MenuItem href="https://www.reddit.com/r/PugLife/comments/abc123/" icon="external">
        Open on Reddit
      </MenuItem>
    </>
  )
}

/**
 * The menu open, as a person sees it after pressing "...". Under 768px it is a sheet on the bottom
 * edge over a dimmed page, titled Options, with a round gray close button and a line under the
 * title, and rows of icon and label. From 768px it is a small menu under the button, ending where
 * the button ends. Rows are a plain button, a submit button in its own form, and a link that opens
 * a new tab.
 *
 * @summary the menu open: a bottom sheet on phones and a small menu from 768px
 */
export const Open = meta.story({
  name: 'Open',
  render: () => (
    <MenuStage>
      <Menu id="menu-story-1" title="Options" triggerLabel="More">
        <Rows />
      </Menu>
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    await expectOpenPanel(canvasElement)
    await expectApprovedLook(canvasElement, 'menu-open', { forcedStates: false })
  },
})

/**
 * Rows that show a state. The current choice is a gray row, like the view switcher's, with
 * `aria-pressed` on a button. A pending row is dimmed and reads as busy, and stays focusable so
 * the focus isn't lost while it works. A disabled row is gray and leaves the tab order. A long
 * label wraps inside the row instead of widening the panel.
 *
 * @summary rows that are current, pending, disabled or have a long label
 */
export const RowStates = meta.story({
  name: 'Row states',
  render: () => (
    <MenuStage>
      <Menu id="menu-story-2" title="Options" triggerLabel="More">
        <MenuItem icon="notifications" on onClick={noop}>
          Following
        </MenuItem>
        <MenuItem action="/hide" icon="hide" pending>
          Hide
        </MenuItem>
        <MenuItem disabled icon="report" onClick={noop}>
          Report
        </MenuItem>
        <MenuItem icon="share" onClick={noop}>
          Copy as Markdown with a label so long that it has to wrap onto a second line in a narrow
          panel
        </MenuItem>
      </Menu>
    </MenuStage>
  ),
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    const following = canvas.getByRole('button', { name: 'Following' })
    const hide = canvas.getByRole('button', { name: 'Hide' })
    const report = canvas.getByRole('button', { name: 'Report' })
    await expect(following).toHaveAttribute('aria-pressed', 'true')
    await expect(getComputedStyle(following).backgroundColor).toBe(
      byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'),
    )
    await expect(hide).toHaveAttribute('aria-busy', 'true')
    await expect(hide).toHaveAttribute('aria-disabled', 'true')
    await expect(hide).not.toBeDisabled()
    await expect(getComputedStyle(hide).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
    await expect(report).toBeDisabled()
    const long = canvas.getByRole('button', { name: /^Copy as Markdown with/ })
    await expect(boxOf(long).height).toBeGreaterThan(44)
    await expect(long.scrollWidth).toBeLessThanOrEqual(long.clientWidth)
    await expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth)
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )
  },
})

/**
 * More rows than fit. The panel stops at 80% of the screen's height and the rows scroll inside
 * it, under a title that stays put. The scrim catches a tap on the page, and while a sheet is open the page behind stops scrolling (`app/styles/base.css`); a drag on the scrim, the title or a row was checked on an iOS simulator. On a wide screen the
 * menu stops at 480px.
 *
 * @summary a tall menu scrolls inside itself
 */
export const Tall = meta.story({
  name: 'Tall',
  render: () => (
    <MenuStage>
      <Menu id="menu-story-3" title="Options" triggerLabel="More">
        {Array.from({ length: 24 }, (_, index) => (
          <MenuItem icon="report" key={index} onClick={noop}>
            {`Row ${index + 1}`}
          </MenuItem>
        ))}
      </Menu>
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    const list = panel.querySelector('ul')!
    const sheet = list.parentElement!
    const rect = sheet.getBoundingClientRect()
    await expect(rect.height).toBeLessThanOrEqual(window.innerHeight * (isAnchored() ? 1 : 0.8) + 1)
    await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight)
    await expect(getComputedStyle(list).overflowY).toBe('auto')
    await expect(getComputedStyle(sheet).overflowY).toBe('hidden')
    await expect(
      panel.querySelector('[id$="-title"]')!.getBoundingClientRect().top,
    ).toBeGreaterThanOrEqual(rect.top)
  },
})
