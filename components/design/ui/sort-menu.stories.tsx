import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { FEED_SORTS, TIME_RANGE_OPTIONS } from '@/components/design/story/feed-sorts'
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
import { SortMenu, type SortOption } from '@/components/design/ui/dropdown-menu'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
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

/** Top's sort and its time range side by side, as the home feed shows them. */
function SortAndRange({ id }: { id: string }) {
  return (
    <div style={{ display: 'flex' }}>
      <SortMenu current="top" id={`${id}-sort`} options={FEED_SORTS} variant="feed" />
      <SortMenu current="day" id={`${id}-range`} options={TIME_RANGE_OPTIONS} variant="feed" />
    </div>
  )
}

const TEXT_2 = ['rgb(92, 108, 116)', 'rgb(139, 162, 173)'] as const
const FILL_SELECTED = ['rgb(201, 215, 222)', 'rgb(61, 73, 78)'] as const

/** The feed button's look at rest: plain gray text, no fill, 10px sides, a 16px caret 4px after the label. */
async function expectFeedTriggerAtRest(trigger: HTMLElement) {
  await expect(boxOf(trigger).height).toBe(32)
  await expect(getComputedStyle(trigger).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  await expect(getComputedStyle(trigger).color).toBe(byTheme(TEXT_2[0], TEXT_2[1]))
  await expect(getComputedStyle(trigger).paddingLeft).toBe('10px')
  await expect(getComputedStyle(trigger).paddingRight).toBe('10px')
  await expect(getComputedStyle(trigger).columnGap).toBe('4px')
  await expect(parseFloat(getComputedStyle(trigger).borderTopLeftRadius)).toBeGreaterThanOrEqual(
    boxOf(trigger).height / 2,
  )
  await expect(boxOf(trigger.querySelector('svg')!)).toEqual({ width: 16, height: 16 })
  await expectTapArea(trigger)
}

/** The feed button while its menu is open: the selected fill, and the same gray text. */
async function expectFeedTriggerOpen(trigger: HTMLElement) {
  await expect(getComputedStyle(trigger).backgroundColor).toBe(
    byTheme(FILL_SELECTED[0], FILL_SELECTED[1]),
  )
  await expect(getComputedStyle(trigger).color).toBe(byTheme(TEXT_2[0], TEXT_2[1]))
}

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
 * The home feed's sort button at rest: plain gray text with the current sort (Best) and a caret,
 * no fill and no `Sort by:` label. It turns gray while its menu is open.
 *
 * @summary the feed's Sort by button, closed
 */
export const FeedClosed = meta.story({
  name: 'Feed, closed',
  tags: HIDDEN,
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
    await expectFeedTriggerAtRest(trigger)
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
    const { panel, trigger } = await expectDropdownPanel(canvasElement)
    await expect(panel).toHaveAccessibleName('Sort by')
    await expect(trigger).toHaveAccessibleName('Sort by: Best')
    await expectFeedTriggerOpen(trigger)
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
 * Top's time range beside the sort: two buttons with no gap, Top and Today, both plain gray text
 * and closed. Today is named `Sort by: Today`.
 *
 * @summary the feed's Sort and time range buttons, closed
 */
export const TopWithTimeRange = meta.story({
  name: 'Top with a time range',
  render: () => (
    <MenuStage edge="start">
      <SortAndRange id="sort-story-pair" />
    </MenuStage>
  ),
  play: async ({ canvas, canvasElement }) => {
    const sort = canvas.getByRole('button', { name: 'Sort by: Top' })
    const range = canvas.getByRole('button', { name: 'Sort by: Today' })
    await expectFeedTriggerAtRest(sort)
    await expectFeedTriggerAtRest(range)
    await expect(
      Math.round(range.getBoundingClientRect().left - sort.getBoundingClientRect().right),
    ).toBe(0)
    const panels = [...canvasElement.querySelectorAll<HTMLElement>('[popover]')]
    await expect(new Set(panels.map((panel) => panel.id)).size).toBe(2)
    for (const panel of panels) await expect(panel.matches(':popover-open')).toBe(false)
    await expectApprovedLook(canvasElement, 'sort-menu-time-range-closed', { forcedStates: false })
  },
})

/**
 * The time range's menu open: titled Sort by, with Now, Today, This Week, This Month, This Year
 * and All Time as text rows that link to `/?sort=top&t=<range>`. Today is the current row. The
 * button beside it is plain, and the open one is gray.
 *
 * @summary the time range menu open, text only
 */
export const TimeRangeOpen = meta.story({
  name: 'Time range, open',
  render: () => (
    <MenuStage edge="start">
      <SortAndRange id="sort-story-range" />
    </MenuStage>
  ),
  play: async ({ canvas, canvasElement }) => {
    const sort = canvas.getByRole('button', { name: 'Sort by: Top' })
    const { panel: range, trigger } = await expectDropdownPanel(canvasElement, { index: 1 })
    await expect(trigger).toHaveAccessibleName('Sort by: Today')
    await expect(range).toHaveAccessibleName('Sort by')
    const links = [...range.querySelectorAll('li a')]
    await expect(links.map((link) => link.textContent)).toEqual([
      'Now',
      'Today',
      'This Week',
      'This Month',
      'This Year',
      'All Time',
    ])
    await expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/?sort=top&t=hour',
      '/?sort=top&t=day',
      '/?sort=top&t=week',
      '/?sort=top&t=month',
      '/?sort=top&t=year',
      '/?sort=top&t=all',
    ])
    await expect(range.querySelectorAll('li svg')).toHaveLength(0)
    await expect(range.querySelectorAll('a[aria-current]')).toHaveLength(1)
    await expect(canvas.getByRole('link', { hidden: true, name: 'Today' })).toHaveAttribute(
      'aria-current',
      'true',
    )
    await expectFeedTriggerOpen(trigger)
    await expect(getComputedStyle(sort).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expectApprovedLook(canvasElement, 'sort-menu-time-range-open', { forcedStates: false })
  },
})

/**
 * Each range as the current one, a button each. The button shows that range and is named
 * `Sort by: <range>`.
 *
 * @summary the time range button for each range
 */
export const EachRange = meta.story({
  name: 'Each range',
  tags: HIDDEN,
  render: () => (
    <div style={{ display: 'grid', gap: 8, padding: 16, justifyItems: 'start' }}>
      {TIME_RANGE_OPTIONS.map((range) => (
        <SortMenu
          current={range.value}
          id={`sort-story-range-${range.value}`}
          key={range.value}
          options={TIME_RANGE_OPTIONS}
          variant="feed"
        />
      ))}
    </div>
  ),
  play: async ({ canvas }) => {
    for (const range of TIME_RANGE_OPTIONS) {
      await expect(
        canvas.getByRole('button', { hidden: true, name: `Sort by: ${range.label}` }),
      ).toHaveTextContent(range.label)
    }
  },
})

/**
 * Each range's panel marks only its own row with `aria-current`. The panels open in turn here,
 * out of the sidebar, so the story above never leaves a panel open.
 */
export const EachRangeOpens = EachRange.extend({
  name: 'Each range opens',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async ({ canvasElement }) => {
    for (const range of TIME_RANGE_OPTIONS) {
      const panel = canvasElement.querySelector<HTMLElement>(`#sort-story-range-${range.value}`)!
      await interact(async () => {
        panel.showPopover()
        const current = [...panel.querySelectorAll('a[aria-current="true"]')]
        await expect(current.map((link) => link.textContent)).toEqual([range.label])
        panel.hidePopover()
      })
    }
  }),
})

/**
 * Top and Today at a phone's right edge. The range menu is open and stays on screen: it opens
 * under its button and shifts or flips to fit.
 *
 * @summary the pair at the right edge with the range menu open
 */
export const PairAtRightEdge = meta.story({
  name: 'Pair at the right edge',
  tags: HIDDEN,
  render: () => (
    <MenuStage edge="end">
      <SortAndRange id="sort-story-edge" />
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel: range } = await openMenu(canvasElement, 1)
    const sheet = range.firstElementChild!.getBoundingClientRect()
    await expect(sheet.left).toBeGreaterThanOrEqual(0)
    await expect(sheet.right).toBeLessThanOrEqual(window.innerWidth)
    await expect(sheet.top).toBeGreaterThanOrEqual(0)
    await expect(sheet.bottom).toBeLessThanOrEqual(window.innerHeight)
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )
  },
})

/** Opening one menu of the pair closes the other, and only the open button is gray. */
export const PairOpensOne = PairAtRightEdge.extend({
  name: 'Pair opens one',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async ({ canvas, canvasElement }) => {
    const sortPanel = canvasElement.querySelector<HTMLElement>('#sort-story-edge-sort')!
    const rangePanel = canvasElement.querySelector<HTMLElement>('#sort-story-edge-range')!
    await expect(new Set([sortPanel.id, rangePanel.id]).size).toBe(2)
    const sort = canvas.getByRole('button', { name: 'Sort by: Top' })
    const range = canvas.getByRole('button', { name: 'Sort by: Today' })
    await interact(async () => {
      if (!rangePanel.matches(':popover-open')) range.click()
      await waitFor(() => expect(rangePanel.matches(':popover-open')).toBe(true))
      sort.click()
      await waitFor(() => expect(sortPanel.matches(':popover-open')).toBe(true))
      await expect(rangePanel.matches(':popover-open')).toBe(false)
      await expectFeedTriggerOpen(sort)
      await expect(getComputedStyle(range).backgroundColor).toBe('rgba(0, 0, 0, 0)')
      sortPanel.hidePopover()
    })
  }),
})

/**
 * Every sort as the current one, a menu each. The button shows that sort and is named after it.
 *
 * @summary the button for each sort
 */
export const EachCurrent = meta.story({
  name: 'Each current',
  tags: HIDDEN,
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
  tags: HIDDEN,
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
