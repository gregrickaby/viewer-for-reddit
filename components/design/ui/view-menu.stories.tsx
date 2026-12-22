import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { canAnchor, expectDropdownPanel, menuIn } from '@/components/design/story/menu-play'
import { MenuStage } from '@/components/design/story/menu-stage'
import { boxOf, byTheme, expectApprovedLook, expectTapArea } from '@/components/design/story/play'
import { ViewMenu } from '@/components/design/ui/dropdown-menu'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Molecules/View menu',
  component: ViewMenu,
  parameters: { layout: 'fullscreen' },
})

const TEXT_2 = ['rgb(92, 108, 116)', 'rgb(139, 162, 173)'] as const

/**
 * At rest: a plain button with only the current view's icon and a caret, both 16px, named
 * `View: Card`. It is 32px tall with a 44px tap area on touch screens. The panel is closed.
 *
 * @summary the view button, closed
 */
export const Closed = meta.story({
  name: 'Closed',
  tags: HIDDEN,
  render: () => (
    <MenuStage edge="start">
      <ViewMenu cardHref="/?view=card" compactHref="/?view=compact" current="card" id="view-1" />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel, trigger } = menuIn(canvasElement)
    await expect(trigger).toHaveAccessibleName('View: Card')
    await expect(trigger).toHaveTextContent('')
    await expect(trigger).not.toHaveAttribute('aria-haspopup')
    await expect(boxOf(trigger).height).toBe(32)
    await expect(getComputedStyle(trigger).color).toBe(byTheme(TEXT_2[0], TEXT_2[1]))
    const icons = [...trigger.querySelectorAll('svg')]
    await expect(icons).toHaveLength(2)
    for (const icon of icons) await expect(boxOf(icon)).toEqual({ width: 16, height: 16 })
    await expectTapArea(trigger)
    await expect(panel.matches(':popover-open')).toBe(false)
  },
})

/**
 * The menu open with Card current: a small menu under the button at every width, titled View,
 * with a filled card icon on the gray Card row and a plain compact icon on the other. A browser
 * that can't anchor shows the sheet at the bottom instead.
 *
 * @summary the view menu open, with Card current
 */
export const OpenCard = meta.story({
  name: 'Open, Card current',
  render: () => (
    <MenuStage edge="start">
      <ViewMenu cardHref="/?view=card" compactHref="/?view=compact" current="card" id="view-2" />
    </MenuStage>
  ),
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await expectDropdownPanel(canvasElement)
    await expect(panel).toHaveAccessibleName('View')
    await expect(panel.querySelector('[id$="-title"]')).toHaveTextContent('View')
    if (canAnchor()) await expect(panel.querySelector('[id$="-title"]')).toBeVisible()
    await expect(panel.querySelectorAll('li')).toHaveLength(2)
    const card = canvas.getByRole('link', { hidden: true, name: 'Card' })
    await expect(card).toHaveAttribute('aria-current', 'true')
    await expect(getComputedStyle(card).backgroundColor).toBe(
      byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'),
    )
    await expect(canvas.getByRole('link', { hidden: true, name: 'Compact' })).not.toHaveAttribute(
      'aria-current',
    )
    await expectApprovedLook(canvasElement, 'view-menu-open-card', { forcedStates: false })
  },
})

/**
 * The same menu with Compact current. The button shows the compact icon and is named
 * `View: Compact`; the Compact row is gray and the Card icon is the plain one.
 *
 * @summary the view menu open, with Compact current
 */
export const OpenCompact = meta.story({
  name: 'Open, Compact current',
  tags: HIDDEN,
  render: () => (
    <MenuStage edge="start">
      <ViewMenu cardHref="/?view=card" compactHref="/?view=compact" current="compact" id="view-3" />
    </MenuStage>
  ),
  play: async ({ canvas, canvasElement }) => {
    const { trigger } = await expectDropdownPanel(canvasElement)
    await expect(trigger).toHaveAccessibleName('View: Compact')
    const compact = canvas.getByRole('link', { hidden: true, name: 'Compact' })
    await expect(compact).toHaveAttribute('aria-current', 'true')
    await expect(getComputedStyle(compact).backgroundColor).toBe(
      byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'),
    )
    await expect(canvas.getByRole('link', { hidden: true, name: 'Card' })).not.toHaveAttribute(
      'aria-current',
    )
    await expectApprovedLook(canvasElement, 'view-menu-open-compact', { forcedStates: false })
  },
})

/**
 * The menu with a Server Action: each row is a form that posts the view, so it works without
 * script. The Card row is pressed as the current view.
 *
 * @summary the view menu as forms
 */
export const AsForms = meta.story({
  name: 'As forms',
  tags: HIDDEN,
  render: () => (
    <MenuStage edge="start">
      <ViewMenu action="/design" current="card" id="view-4" />
    </MenuStage>
  ),
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await expectDropdownPanel(canvasElement)
    await expect(panel.querySelectorAll('form')).toHaveLength(2)
    for (const form of panel.querySelectorAll('form')) {
      await expect(form).toHaveAttribute('method', 'post')
    }
    const views = [...panel.querySelectorAll<HTMLInputElement>('input[name="view"]')]
    await expect(views.map((input) => input.value)).toEqual(['card', 'compact'])
    const compact = canvas.getByRole('button', { hidden: true, name: 'Compact' })
    await expect(compact).toHaveAttribute('type', 'submit')
    await expect(canvas.getByRole('button', { hidden: true, name: 'Card' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  },
})
