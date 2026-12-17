import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { SortMenu, type SortOption } from '@/components/design/dropdown-menu'
import { FEED_SORTS } from '@/components/design/story/feed-sorts'
import {
  canAnchor,
  expectDropdownPanel,
  menuIn,
  openMenu,
} from '@/components/design/story/menu-play'
import { MenuStage } from '@/components/design/story/menu-stage'
import {
  boxOf,
  byTheme,
  expectApprovedLook,
  expectTapArea,
  interact,
  withMoves,
} from '@/components/design/story/play'

const meta = preview.meta({
  title: 'Molecules/Sort menu',
  component: SortMenu,
  parameters: { layout: 'fullscreen' },
})

const PAGE = '/r/PlantClinic/comments/abc123/repotting_a_rootbound_fern'

/** The six comment sorts, each a link to the page it is shown on. */
type CommentSort = 'confidence' | 'top' | 'new' | 'controversial' | 'old' | 'qa'

const COMMENT_SORTS: SortOption<CommentSort>[] = [
  { value: 'confidence', label: 'Best', icon: 'best', href: `${PAGE}?sort=confidence` },
  { value: 'top', label: 'Top', icon: 'top', href: `${PAGE}?sort=top` },
  { value: 'new', label: 'New', icon: 'new', href: `${PAGE}?sort=new` },
  {
    value: 'controversial',
    label: 'Controversial',
    icon: 'controversial',
    href: `${PAGE}?sort=controversial`,
  },
  { value: 'old', label: 'Old', icon: 'archive', href: `${PAGE}?sort=old` },
  { value: 'qa', label: 'Q&A', icon: 'author', href: `${PAGE}?sort=qa` },
]

const TEXT_2 = ['rgb(92, 108, 116)', 'rgb(139, 162, 173)'] as const

/** The label, the button and its caret, as they sit at rest. */
async function expectTrigger(canvasElement: HTMLElement, name: string) {
  const { trigger } = menuIn(canvasElement)
  await expect(trigger).toHaveAccessibleName(name)
  await expect(trigger).not.toHaveAttribute('aria-haspopup')
  await expect(boxOf(trigger).height).toBe(32)
  await expect(getComputedStyle(trigger).color).toBe(byTheme(TEXT_2[0], TEXT_2[1]))
  await expect(getComputedStyle(trigger).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  await expect(getComputedStyle(trigger).paddingLeft).toBe('10px')
  await expect(getComputedStyle(trigger).paddingRight).toBe('10px')
  const caret = trigger.querySelector('svg:last-child, span:last-child svg')!
  await expect(boxOf(caret)).toEqual({ width: 16, height: 16 })
  await expectTapArea(trigger)
  const label = trigger.parentElement!.firstElementChild!
  await expect(label).toHaveTextContent('Sort by:')
  await expect(getComputedStyle(label).fontSize).toBe('12px')
  await expect(getComputedStyle(label).lineHeight).toBe('16px')
  await expect(getComputedStyle(label).fontWeight).toBe('400')
  await expect(getComputedStyle(label).color).toBe(byTheme(TEXT_2[0], TEXT_2[1]))
  return trigger
}

/**
 * At rest: a `Sort by:` label, then a plain button with the current sort and a caret. The button
 * is named `Sort by Top`, 32px tall with a 44px tap area on touch screens, and shows a gray pill
 * on hover. The panel is closed.
 *
 * @summary the Sort by label and its button, closed
 */
export const Closed = meta.story({
  name: 'Closed',
  render: () => (
    <MenuStage edge="start">
      <SortMenu current="top" id="sort-story-1" options={COMMENT_SORTS} />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    await expectTrigger(canvasElement, 'Sort by Top')
    await expect(menuIn(canvasElement).panel.matches(':popover-open')).toBe(false)
    await expectApprovedLook(canvasElement, 'sort-menu-closed', { forcedStates: false })
  },
})

/**
 * The menu open under its button at every width, phones included: a small menu with the
 * anchored menu's look, starting at the button's start edge, and flipped above the button when
 * there is no room below. It has no title, and is named `Sort by`. Each row has a 20px icon, and
 * the current sort is a gray row with `aria-current`. A browser that can't anchor shows the
 * sheet at the bottom instead.
 *
 * @summary the sort menu open under its button
 */
export const Open = meta.story({
  name: 'Open',
  render: () => (
    <MenuStage edge="start">
      <SortMenu current="top" id="sort-story-2" options={COMMENT_SORTS} />
    </MenuStage>
  ),
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await expectDropdownPanel(canvasElement)
    await expect(panel).toHaveAccessibleName('Sort by')
    const links = [...panel.querySelectorAll('li a')]
    await expect(links.map((link) => link.textContent)).toEqual(
      COMMENT_SORTS.map((sort) => sort.label),
    )
    const top = canvas.getByRole('link', { hidden: true, name: 'Top' })
    await expect(top).toHaveAttribute('aria-current', 'true')
    await expect(getComputedStyle(top).backgroundColor).toBe(
      byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'),
    )
    await expect(panel.querySelectorAll('a[aria-current]')).toHaveLength(1)
    if (canAnchor()) await expect(panel.querySelector('[id$="-title"]')).not.toBeVisible()
    for (const icon of panel.querySelectorAll('li svg')) {
      await expect(boxOf(icon)).toEqual({ width: 20, height: 20 })
    }
    await expectApprovedLook(canvasElement, 'sort-menu-open', { forcedStates: false })
  },
})

/**
 * The home feed's sort button at rest: a filled gray pill with the current sort (Best) and a caret, and no `Sort by:` label.
 *
 * @summary the feed's Sort by button, closed
 */
export const FeedClosed = meta.story({
  name: 'Feed, closed',
  render: () => (
    <MenuStage edge="start">
      <SortMenu current="best" id="sort-story-feed-closed" options={FEED_SORTS} variant="feed" />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { trigger } = menuIn(canvasElement)
    await expect(trigger).toHaveAccessibleName('Sort by: Best')
    await expect(trigger.parentElement).toBe(
      canvasElement.querySelector('[data-sheet]')!.parentElement,
    )
    await expect(canvasElement).not.toHaveTextContent('Sort by:')
    await expect(boxOf(trigger).height).toBe(32)
    await expect(getComputedStyle(trigger).backgroundColor).toBe(
      byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'),
    )
    await expect(getComputedStyle(trigger).color).toBe(
      byTheme('rgb(0, 0, 0)', 'rgb(255, 255, 255)'),
    )
    await expect(parseFloat(getComputedStyle(trigger).borderTopLeftRadius)).toBeGreaterThanOrEqual(
      boxOf(trigger).height / 2,
    )
    await expect(getComputedStyle(trigger).paddingLeft).toBe('12px')
    await expect(getComputedStyle(trigger).paddingRight).toBe('12px')
    await expectTapArea(trigger)
    await expect(menuIn(canvasElement).panel.matches(':popover-open')).toBe(false)
    await expectApprovedLook(canvasElement, 'sort-menu-feed-closed', { forcedStates: false })
  },
})

/**
 * The home feed's sort menu open, titled Sort by: Best, Hot, New, Top and Rising as text only, with no icons.
 * The current row (Best) is gray with `aria-current`, and the labels start where an icon's left
 * edge would.
 *
 * @summary the feed's sort menu open, text only
 */
export const FeedOpen = meta.story({
  name: 'Feed, open',
  render: () => (
    <MenuStage edge="start">
      <SortMenu current="best" id="sort-story-feed-open" options={FEED_SORTS} variant="feed" />
    </MenuStage>
  ),
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await expectDropdownPanel(canvasElement)
    await expect(panel).toHaveAccessibleName('Sort by')
    await expect(canvasElement.querySelector('button[popovertarget]')).toHaveAccessibleName(
      'Sort by: Best',
    )
    if (canAnchor()) await expect(panel.querySelector('[id$="-title"]')).toBeVisible()
    await expect(panel.querySelector('[id$="-title"]')).toHaveTextContent('Sort by')
    const links = [...panel.querySelectorAll('li a')]
    await expect(links.map((link) => link.textContent)).toEqual([
      'Best',
      'Hot',
      'New',
      'Top',
      'Rising',
    ])
    await expect(links.map((link) => link.getAttribute('href'))).toEqual(
      FEED_SORTS.map((sort) => sort.href),
    )
    await expect(panel.querySelectorAll('li svg')).toHaveLength(0)
    const best = canvas.getByRole('link', { hidden: true, name: 'Best' })
    await expect(best).toHaveAttribute('aria-current', 'true')
    await expect(getComputedStyle(best).backgroundColor).toBe(
      byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'),
    )
    await expect(panel.querySelectorAll('a[aria-current]')).toHaveLength(1)
    for (const link of links) {
      await expect(boxOf(link).height).toBeGreaterThanOrEqual(
        matchMedia('(pointer: coarse)').matches ? 44 : 40,
      )
      await expect(getComputedStyle(link).paddingLeft).toBe('12px')
    }
    await expectApprovedLook(canvasElement, 'sort-menu-feed-open', { forcedStates: false })
  },
})

/**
 * Every sort as the current one, a menu each. The button shows that sort and is named after it.
 *
 * @summary the button for each sort
 */
export const EachCurrent = meta.story({
  name: 'Each current',
  render: () => (
    <div style={{ display: 'grid', gap: 8, padding: 16, justifyItems: 'start' }}>
      {COMMENT_SORTS.map((sort) => (
        <SortMenu
          current={sort.value}
          id={`sort-story-each-${sort.value}`}
          key={sort.value}
          options={COMMENT_SORTS}
        />
      ))}
    </div>
  ),
  play: async ({ canvas }) => {
    for (const sort of COMMENT_SORTS) {
      await expect(
        canvas.getByRole('button', { hidden: true, name: `Sort by ${sort.label}` }),
      ).toHaveTextContent(sort.label)
    }
  },
})

/**
 * Each sort's panel marks only its own row with `aria-current`. The panels open in turn here, out
 * of the sidebar, so the story above never leaves a panel open.
 */
export const EachCurrentOpens = EachCurrent.extend({
  name: 'Each current opens',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async ({ canvasElement }) => {
    for (const sort of COMMENT_SORTS) {
      const panel = canvasElement.querySelector<HTMLElement>(`#sort-story-each-${sort.value}`)!
      await interact(async () => {
        panel.showPopover()
        const current = [...panel.querySelectorAll('a[aria-current="true"]')]
        await expect(current.map((link) => link.textContent)).toEqual([sort.label])
        panel.hidePopover()
      })
    }
  }),
})

/**
 * Fourteen rows, more than half the screen holds. The menu stops at half the screen's height
 * (480px at most) and the rows scroll inside it, on a phone too.
 *
 * @summary a long list of sorts scrolls inside the menu
 */
export const Tall = meta.story({
  name: 'Tall',
  render: () => (
    <MenuStage edge="start">
      <SortMenu
        current="sort-3"
        id="sort-story-tall"
        options={Array.from({ length: 14 }, (_, index) => ({
          value: `sort-${index + 1}`,
          label: `Sort ${index + 1}`,
          icon: 'top' as const,
          href: `${PAGE}?sort=${index + 1}`,
        }))}
      />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel } = await expectDropdownPanel(canvasElement)
    const list = panel.querySelector('ul')!
    await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight)
    await expect(getComputedStyle(list).overflowY).toBe('auto')
    await expect(getComputedStyle(list.parentElement!).overflowY).toBe('hidden')
  },
})

/**
 * A sort with a very long name. On a 390px phone the button shortens its label with an ellipsis
 * and the page doesn't scroll sideways. The long row wraps inside the menu.
 *
 * @summary a long sort name stays inside a phone's width
 */
export const LongLabel = meta.story({
  name: 'Long label',
  render: () => (
    <MenuStage edge="start">
      <SortMenu
        current="long"
        id="sort-story-long"
        options={[
          ...COMMENT_SORTS.slice(0, 2),
          {
            value: 'long',
            label: 'Most helpful answers from people who have grown this plant for years',
            icon: 'author',
            href: `${PAGE}?sort=long`,
          },
        ]}
      />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { trigger } = menuIn(canvasElement)
    await expect(trigger.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth)
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )
    const { panel } = await openMenu(canvasElement)
    const rect = panel.querySelector('ul')!.parentElement!.getBoundingClientRect()
    await expect(rect.right).toBeLessThanOrEqual(window.innerWidth)
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )
  },
})
