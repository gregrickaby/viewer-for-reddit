import type { ComponentProps } from 'react'
import { expect, waitFor, within } from 'storybook/test'

import preview from '@/.storybook/preview'
import {
  boxOf,
  byTheme,
  expectApprovedLook,
  expectTapArea,
  hoverWithMouse,
  interact,
  isCoarsePointer,
  withMoves,
  atRest,
} from '@/components/design/story/play'
import { Tabs, type Tab } from '@/components/design/ui/tabs'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const TABS: Tab[] = [
  { href: '/r/PlantClinic', label: 'Posts', current: false },
  { href: '/r/PlantClinic/comments', label: 'Comments', current: true },
  { href: '/r/PlantClinic/about', label: 'About', current: false },
]

const MANY: Tab[] = [
  'Posts',
  'Comments',
  'About',
  'Media',
  'Saved',
  'Upvoted',
  'Downvoted',
  'Hidden',
].map((label) => ({
  href: `/r/PlantClinic/${label.toLowerCase()}`,
  label,
  current: label === 'Comments',
}))

const meta = preview.meta({
  title: 'Molecules/Tabs',
  component: Tabs,
  args: { label: 'Community pages', tabs: TABS },
})

/**
 * Three tabs with the middle one current. The current tab has bright text and a 2px bar flush
 * with its bottom edge, exactly as wide as its text. The others have muted text and no bar.
 *
 * @summary a row of tabs with an underline on the current one
 */
export const Underline = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const current = canvas.getByRole('link', { name: 'Comments' })
    const posts = canvas.getByRole('link', { name: 'Posts' })
    const about = canvas.getByRole('link', { name: 'About' })
    await expect(current).toHaveAttribute('aria-current', 'page')
    await expect(posts).not.toHaveAttribute('aria-current')
    await expect(about).not.toHaveAttribute('aria-current')
    await expect(getComputedStyle(current).color).toBe(
      byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'),
    )
    await expect(getComputedStyle(posts).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
    const bar = getComputedStyle(current, '::after')
    await expect(bar.height).toBe('2px')
    await expect(bar.bottom).toBe('0px')
    await expect(Math.round(parseFloat(bar.width))).toBe(boxOf(current).width)
    await expect(bar.backgroundColor).toBe(byTheme('rgb(24, 28, 31)', 'rgb(219, 228, 233)'))
    await expect(getComputedStyle(posts, '::after').content).toBe('none')
    await expect(getComputedStyle(about, '::after').content).toBe('none')
    await expect(
      Math.round(current.getBoundingClientRect().left - posts.getBoundingClientRect().right),
    ).toBe(32)
    await expect(getComputedStyle(current).paddingLeft).toBe('0px')
    await expect(boxOf(current).height).toBe(isCoarsePointer() ? 44 : 40)
    await expectTapArea(current)
    await expectApprovedLook(canvasElement, 'tabs-underline', { forcedStates: false })
  },
})

/**
 * The same three tabs in the pill look. The current tab is filled with the selected fill, and
 * the others are plain.
 *
 * @summary a row of tabs with a pill on the current one
 */
export const Pill = meta.story({
  args: { look: 'pill' },
  play: async ({ canvas, canvasElement }) => {
    const current = canvas.getByRole('link', { name: 'Comments' })
    const posts = canvas.getByRole('link', { name: 'Posts' })
    await expect(current).toHaveAttribute('aria-current', 'page')
    await expect(getComputedStyle(current).backgroundColor).toBe(
      byTheme('rgb(201, 215, 222)', 'rgb(61, 73, 78)'),
    )
    await expect(getComputedStyle(current).color).toBe(
      byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'),
    )
    await expect(getComputedStyle(posts).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expect(getComputedStyle(posts).color).toBe(
      byTheme('rgb(24, 28, 31)', 'rgb(219, 228, 233)'),
    )
    await expect(
      Math.round(current.getBoundingClientRect().left - posts.getBoundingClientRect().right),
    ).toBe(8)
    await expect(getComputedStyle(current).paddingLeft).toBe(isCoarsePointer() ? '12px' : '16px')
    await expectTapArea(current)
    await expectApprovedLook(canvasElement, 'tabs-pill', { forcedStates: false })
  },
})

/**
 * Hovering another tab in the underline look shows a muted 2px bar under it and turns its
 * text to plain text. The current tab keeps its own bar and bright text.
 *
 * @summary hovering an underline tab that isn't current
 */
export const UnderlineHover = meta.story({
  name: 'Underline, hover',
  tags: HIDDEN,
  play: withMoves(async ({ canvas }) => {
    const other = canvas.getByRole('link', { name: 'Posts' })
    const current = canvas.getByRole('link', { name: 'Comments' })
    await expect(getComputedStyle(other, '::after').content).toBe('none')
    await expect(getComputedStyle(other).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
    await interact(async () => {
      if (!(await hoverWithMouse(other))) return
      await waitFor(() =>
        expect(getComputedStyle(other).color).toBe(
          byTheme('rgb(24, 28, 31)', 'rgb(219, 228, 233)'),
        ),
      )
      await waitFor(() =>
        expect(getComputedStyle(other, '::after').backgroundColor).toBe(
          byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
        ),
      )
      await expect(getComputedStyle(current).color).toBe(
        byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'),
      )
      await expect(getComputedStyle(current, '::after').backgroundColor).toBe(
        byTheme('rgb(24, 28, 31)', 'rgb(219, 228, 233)'),
      )
    })
  }),
})

/**
 * Hovering another pill fills it with the action hover fill and turns its text to action
 * contrast. The current pill keeps its selected fill.
 *
 * @summary hovering a pill that isn't current
 */
export const PillHover = meta.story({
  name: 'Pill, hover',
  args: { look: 'pill' },
  tags: HIDDEN,
  play: withMoves(async ({ canvas }) => {
    const other = canvas.getByRole('link', { name: 'Posts' })
    const current = canvas.getByRole('link', { name: 'Comments' })
    await expect(getComputedStyle(other).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expect(getComputedStyle(other).color).toBe(
      byTheme('rgb(24, 28, 31)', 'rgb(219, 228, 233)'),
    )
    await interact(async () => {
      if (!(await hoverWithMouse(other))) return
      await waitFor(() =>
        expect(getComputedStyle(other).backgroundColor).toBe(
          byTheme('rgb(219, 228, 233)', 'rgb(51, 61, 66)'),
        ),
      )
      await waitFor(() =>
        expect(getComputedStyle(other).color).toBe(byTheme('rgb(0, 0, 0)', 'rgb(255, 255, 255)')),
      )
      await hoverWithMouse(current)
      await waitFor(() =>
        expect(getComputedStyle(current).backgroundColor).toBe(
          byTheme('rgb(201, 215, 222)', 'rgb(61, 73, 78)'),
        ),
      )
      await expect(getComputedStyle(current).color).toBe(
        byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'),
      )
    })
  }),
})

/**
 * The first tab reached with the Tab key: a 2px ring drawn 2px outside the tab, clear of its
 * text and inside the row's clip.
 */
export const Focused = meta.story({
  tags: HIDDEN,
  play: withMoves(async ({ canvas, userEvent }) => {
    const nav = canvas.getByRole('navigation', { name: 'Community pages' })
    const first = canvas.getByRole('link', { name: 'Posts' })
    await interact(async () => {
      await userEvent.tab()
      await expect(first).toHaveFocus()
      const style = getComputedStyle(first)
      await expect(style.outlineStyle).toBe('solid')
      await expect(style.outlineWidth).toBe('2px')
      await expect(style.outlineOffset).toBe('2px')
      await expect(style.outlineColor).toBe(byTheme('rgb(1, 102, 141)', 'rgb(2, 185, 251)'))
      await expect(style.borderRadius).toBe('4px')
      const box = first.getBoundingClientRect()
      const ring = {
        left: box.left - 4,
        right: box.right + 4,
        top: box.top - 4,
        bottom: box.bottom + 4,
      }
      const range = document.createRange()
      range.selectNodeContents(first)
      const text = range.getBoundingClientRect()
      await expect(text.left - ring.left).toBeGreaterThanOrEqual(4)
      await expect(ring.right - text.right).toBeGreaterThanOrEqual(4)
      const clip = nav.getBoundingClientRect()
      await expect(ring.left).toBeGreaterThanOrEqual(clip.left)
      await expect(ring.right).toBeLessThanOrEqual(clip.right)
      await expect(ring.top).toBeGreaterThanOrEqual(clip.top)
      await expect(ring.bottom).toBeLessThanOrEqual(clip.bottom)
    })
  }),
})

/**
 * Eight tabs that overflow a phone's width. The row stays on one line and scrolls sideways.
 *
 * @summary eight tabs that scroll on a phone
 */
export const Many = meta.story({
  tags: HIDDEN,
  args: { tabs: MANY },
  play: async ({ canvas }) => {
    const nav = canvas.getByRole('navigation', { name: 'Community pages' })
    const current = canvas.getByRole('link', { name: 'Comments' })
    await expect(current).toHaveAttribute('aria-current', 'page')
    const links = [...nav.querySelectorAll('a')]
    await expect(links).toHaveLength(8)
    const tops = new Set(links.map((link) => Math.round(link.getBoundingClientRect().top)))
    await expect(tops.size).toBe(1)
    await expect(getComputedStyle(nav).overflowX).toBe('auto')
    if (window.innerWidth < 768) {
      await expect(nav.scrollWidth).toBeGreaterThan(nav.clientWidth)
    }
  },
})

/**
 * A tab with a long label. It stays on one line inside the scrolling row instead of wrapping
 * or widening the page.
 *
 * @summary a tab with a long label stays on one line
 */
export const LongLabel = meta.story({
  name: 'Long label',
  args: {
    tabs: [
      { href: '/r/PlantClinic', label: 'Posts', current: false },
      {
        href: '/r/PlantClinic/comments',
        label: 'Most helpful answers from people who have grown this plant for years',
        current: true,
      },
    ],
  },
  play: async ({ canvas }) => {
    const current = canvas.getByRole('link', {
      name: 'Most helpful answers from people who have grown this plant for years',
    })
    await expect(current).toHaveAttribute('aria-current', 'page')
    await expect(boxOf(current).height).toBe(isCoarsePointer() ? 44 : 40)
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )
  },
})

const COUNTED: Tab[] = [
  { href: '/r/PlantClinic', label: 'Posts', count: '42', current: false },
  { href: '/r/PlantClinic/comments', label: 'Comments', count: '128', current: true },
  { href: '/r/PlantClinic/about', label: 'About', count: '3', current: false },
]

/** The painted distance in pixels from the end of each label to the start of its count. */
async function expectCountGaps(canvasElement: HTMLElement) {
  const links = [...canvasElement.querySelectorAll('a')]
  await expect(links).toHaveLength(COUNTED.length)
  links.forEach((link, index) => {
    const range = document.createRange()
    range.selectNodeContents(link.firstChild!)
    const count = link.querySelector('span')!
    expect(link.firstChild!.textContent).toBe(COUNTED[index]!.label)
    expect(count.textContent?.trim()).toBe(COUNTED[index]!.count)
    expect(count.getBoundingClientRect().left - range.getBoundingClientRect().right).toBeCloseTo(
      4,
      1,
    )
  })
}

/**
 * Tabs with counts after their labels, 4px apart, in the underline look and the pill look. The
 * current tab is the middle one, with 128 comments.
 *
 * @summary tabs with counts in the link text, in both looks
 */
export const WithCounts = meta.story({
  name: 'With counts',
  args: { tabs: COUNTED },
  render: (args) => (
    <div style={{ display: 'grid', gap: 16 }}>
      <Tabs {...args} />
      <Tabs {...args} label="Community pages, pills" look="pill" />
    </div>
  ),
  play: async ({ canvas }) => {
    const underline = canvas.getByRole('navigation', { name: 'Community pages' })
    const current = within(underline).getByRole('link', { name: 'Comments 128' })
    await expect(current).toHaveAttribute('aria-current', 'page')
    await expect(current).toHaveTextContent('128')
    await expect(within(underline).getByRole('link', { name: 'Posts 42' })).toHaveTextContent('42')
    await expectCountGaps(underline)

    const pills = canvas.getByRole('navigation', { name: 'Community pages, pills' })
    await expect(within(pills).getByRole('link', { name: 'Comments 128' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expectCountGaps(pills)
  },
})

const NARROW = 320

function Narrow(args: ComponentProps<typeof Tabs>) {
  return (
    <div style={{ inlineSize: NARROW }}>
      <Tabs {...args} />
    </div>
  )
}

const FIRST_CURRENT = MANY.map((tab, index) => ({ ...tab, current: index === 0 }))
const LAST_CURRENT = MANY.map((tab, index) => ({ ...tab, current: index === MANY.length - 1 }))

function rowOf(canvasElement: HTMLElement) {
  return canvasElement.querySelector('nav')!
}

function coversOf(canvasElement: HTMLElement) {
  const [start, end] = [...canvasElement.querySelectorAll<HTMLElement>('[data-shown]')] as [
    HTMLElement,
    HTMLElement,
  ]
  return { start, end }
}

async function expectArrows(canvasElement: HTMLElement, back: boolean, forward: boolean) {
  const { start, end } = coversOf(canvasElement)
  await waitFor(() => {
    expect(start.dataset.shown).toBe(String(back))
    expect(end.dataset.shown).toBe(String(forward))
  })
  for (const [cover, shown] of [
    [start, back],
    [end, forward],
  ] as const) {
    // Visibility follows the fade, so it flips once the 300ms are over.
    await atRest(cover)
    await waitFor(() =>
      expect(getComputedStyle(cover).visibility).toBe(shown ? 'visible' : 'hidden'),
    )
    await waitFor(() => expect(getComputedStyle(cover).opacity).toBe(shown ? '1' : '0'))
  }
}

/** Waits for the row to stop moving, since the arrows scroll it smoothly. */
async function settled(row: HTMLElement) {
  let last = -1
  let still = 0
  while (still < 4) {
    await new Promise((resolve) => setTimeout(resolve, 50))
    still = row.scrollLeft === last ? still + 1 : 0
    last = row.scrollLeft
  }
}

/** The tabs whole between the arrows, which count as covering what is under them. */
function wholeTabs(canvasElement: HTMLElement, row: HTMLElement) {
  const { start, end } = coversOf(canvasElement)
  const edge = row.getBoundingClientRect()
  const pad = parseFloat(getComputedStyle(row).paddingLeft)
  const left =
    start.dataset.shown === 'true'
      ? start.querySelector('button')!.getBoundingClientRect().right
      : edge.left + pad
  const right =
    end.dataset.shown === 'true'
      ? end.querySelector('button')!.getBoundingClientRect().left
      : edge.right
  return [...row.querySelectorAll('a')]
    .filter((link) => {
      const box = link.getBoundingClientRect()
      return box.left >= left - 0.5 && box.right <= right + 0.5
    })
    .map((link) => link.textContent)
}

type Canvas = Parameters<NonNullable<typeof Underline.input.play>>[0]['canvas']

function Wide(args: ComponentProps<typeof Tabs>) {
  return (
    <div style={{ inlineSize: 480 }}>
      <Tabs {...args} />
    </div>
  )
}

async function playFirst(canvas: Canvas, canvasElement: HTMLElement, look: string) {
  await expect(canvas.queryByRole('button', { name: 'Previous tabs' })).toBeNull()
  await expectArrows(canvasElement, false, true)
  await expect(canvas.getByRole('button', { name: 'More tabs' })).toBeTruthy()
  await expect(rowOf(canvasElement).scrollLeft).toBe(0)
  await expect(coversOf(canvasElement).end.getBoundingClientRect().right).toBeGreaterThanOrEqual(
    rowOf(canvasElement).getBoundingClientRect().right,
  )
  await expectApprovedLook(canvasElement, `tabs-${look}-first`, { forcedStates: false })
}

async function playLast(canvas: Canvas, canvasElement: HTMLElement, look: string) {
  await expectArrows(canvasElement, true, false)
  await expect(canvas.queryByRole('button', { name: 'More tabs' })).toBeNull()
  const last = canvas.getByRole('link', { name: 'Hidden' })
  await expect(last.getBoundingClientRect().right).toBeLessThanOrEqual(
    rowOf(canvasElement).getBoundingClientRect().right,
  )
  await expect(coversOf(canvasElement).start.getBoundingClientRect().left).toBeLessThanOrEqual(
    rowOf(canvasElement).getBoundingClientRect().left,
  )
  await expectApprovedLook(canvasElement, `tabs-${look}-last`, { forcedStates: false })
}

async function playFits(canvas: Canvas, canvasElement: HTMLElement) {
  await waitFor(() => expect(coversOf(canvasElement).start.hidden).toBe(false))
  await expectArrows(canvasElement, false, false)
  await expect(canvas.queryByRole('button')).toBeNull()
}

async function playPress(canvas: Canvas, canvasElement: HTMLElement) {
  const row = rowOf(canvasElement)
  await expectArrows(canvasElement, false, true)
  await interact(async () => {
    const pageBefore = [scrollX, scrollY]
    const seen = new Set(wholeTabs(canvasElement, row))
    const forward = canvas.getByRole('button', { name: 'More tabs' })
    await expectTapArea(forward)
    await expect(boxOf(forward).height).toBe(isCoarsePointer() ? 44 : 32)
    await expect(boxOf(forward).width).toBe(32)
    await expect(getComputedStyle(forward).color).toBe(
      byTheme('rgb(24, 28, 31)', 'rgb(219, 228, 233)'),
    )
    if (await hoverWithMouse(forward)) {
      await waitFor(() =>
        expect(getComputedStyle(forward).backgroundColor).toBe(
          byTheme('rgb(219, 228, 233)', 'rgb(51, 61, 66)'),
        ),
      )
      await expect(getComputedStyle(forward).color).toBe(
        byTheme('rgb(0, 0, 0)', 'rgb(255, 255, 255)'),
      )
    }
    forward.focus()
    for (let press = 0; press < MANY.length; press++) {
      if (coversOf(canvasElement).end.dataset.shown !== 'true') break
      const before = row.scrollLeft
      canvas.getByRole('button', { name: 'More tabs' }).click()
      await settled(row)
      await expect(row.scrollLeft).toBeGreaterThan(before)
      for (const name of wholeTabs(canvasElement, row)) seen.add(name)
      await expect(coversOf(canvasElement).start.dataset.shown).toBe('true')
    }
    await expectArrows(canvasElement, true, false)
    await waitFor(() => expect(canvas.getByRole('button', { name: 'Previous tabs' })).toHaveFocus())
    await expect([...seen].sort()).toEqual(MANY.map((tab) => tab.label).sort())
    for (let press = 0; press < MANY.length; press++) {
      if (coversOf(canvasElement).start.dataset.shown !== 'true') break
      const before = row.scrollLeft
      canvas.getByRole('button', { name: 'Previous tabs' }).click()
      await settled(row)
      await expect(row.scrollLeft).toBeLessThan(before)
    }
    await expectArrows(canvasElement, false, true)
    await waitFor(() => expect(canvas.getByRole('button', { name: 'More tabs' })).toHaveFocus())
    await expect(row.scrollLeft).toBe(0)
    await expect([scrollX, scrollY]).toEqual(pageBefore)
  })
}

/** Eight tabs in a 320px row, the first current: only the forward arrow shows. */
export const ArrowsUnderlineFirst = meta.story({
  name: 'Arrows, underline, first current',
  args: { look: 'underline', tabs: FIRST_CURRENT },
  render: Narrow,
  play: async ({ canvas, canvasElement }) => {
    await playFirst(canvas, canvasElement, 'underline')
  },
})

/** The last tab current: the row opens scrolled to it and only the back arrow shows. */
export const ArrowsUnderlineLast = meta.story({
  name: 'Arrows, underline, last current',
  tags: HIDDEN,
  args: { look: 'underline', tabs: LAST_CURRENT },
  render: Narrow,
  play: async ({ canvas, canvasElement }) => {
    await playLast(canvas, canvasElement, 'underline')
  },
})

/** Tabs that fit their row show no arrow. */
export const ArrowsUnderlineFits = meta.story({
  name: 'Arrows, underline, fits',
  tags: HIDDEN,
  args: { look: 'underline', tabs: TABS },
  render: Wide,
  play: async ({ canvas, canvasElement }) => {
    await playFits(canvas, canvasElement)
  },
})

/** Forward and back presses walk every tab into view without moving the page. */
export const ArrowsUnderlinePress = meta.story({
  name: 'Arrows, underline, press',
  args: { look: 'underline', tabs: FIRST_CURRENT },
  tags: HIDDEN,
  render: Narrow,
  play: withMoves(async ({ canvas, canvasElement }) => {
    await playPress(canvas, canvasElement)
  }),
})

/** Eight tabs in a 320px row, the first current: only the forward arrow shows. */
export const ArrowsPillFirst = meta.story({
  name: 'Arrows, pill, first current',
  tags: HIDDEN,
  args: { look: 'pill', tabs: FIRST_CURRENT },
  render: Narrow,
  play: async ({ canvas, canvasElement }) => {
    await playFirst(canvas, canvasElement, 'pill')
  },
})

/** The last tab current: the row opens scrolled to it and only the back arrow shows. */
export const ArrowsPillLast = meta.story({
  name: 'Arrows, pill, last current',
  args: { look: 'pill', tabs: LAST_CURRENT },
  render: Narrow,
  play: async ({ canvas, canvasElement }) => {
    await playLast(canvas, canvasElement, 'pill')
  },
})

/** Tabs that fit their row show no arrow. */
export const ArrowsPillFits = meta.story({
  name: 'Arrows, pill, fits',
  tags: HIDDEN,
  args: { look: 'pill', tabs: TABS },
  render: Wide,
  play: async ({ canvas, canvasElement }) => {
    await playFits(canvas, canvasElement)
  },
})

/** Forward and back presses walk every tab into view without moving the page. */
export const ArrowsPillPress = meta.story({
  name: 'Arrows, pill, press',
  args: { look: 'pill', tabs: FIRST_CURRENT },
  tags: HIDDEN,
  render: Narrow,
  play: withMoves(async ({ canvas, canvasElement }) => {
    await playPress(canvas, canvasElement)
  }),
})

/**
 * A row that overflows by less than one step, scrolled instantly: one press goes from the very
 * start to the very end, so both arrows flip together and focus must still land on the other one.
 */
export const ArrowsFocusHandoff = meta.story({
  name: 'Arrows, focus handoff',
  args: { tabs: FIRST_CURRENT },
  tags: HIDDEN,
  render: (props) => (
    <div data-box style={{ inlineSize: 'max-content' }}>
      <Tabs {...props} />
    </div>
  ),
  play: withMoves(async ({ canvas, canvasElement }) => {
    await interact(async () => {
      const box = canvasElement.querySelector<HTMLElement>('[data-box]')!
      const row = rowOf(canvasElement)
      row.style.scrollBehavior = 'auto'
      box.style.inlineSize = `${box.getBoundingClientRect().width - 50}px`
      await expectArrows(canvasElement, false, true)
      const forward = canvas.getByRole('button', { name: 'More tabs' })
      forward.focus()
      forward.click()
      await expectArrows(canvasElement, true, false)
      await waitFor(() =>
        expect(canvas.getByRole('button', { name: 'Previous tabs' })).toHaveFocus(),
      )
      const back = canvas.getByRole('button', { name: 'Previous tabs' })
      back.click()
      await expectArrows(canvasElement, false, true)
      await waitFor(() => expect(canvas.getByRole('button', { name: 'More tabs' })).toHaveFocus())
    })
  }),
})

/** Shrinking the row moves a current tab that no longer fits into the clear space, at once. */
export const ArrowsResize = meta.story({
  name: 'Arrows, resize',
  args: { tabs: LAST_CURRENT },
  tags: HIDDEN,
  render: (props) => (
    <div data-box style={{ inlineSize: 'max-content' }}>
      <Tabs {...props} />
    </div>
  ),
  play: withMoves(async ({ canvasElement }) => {
    await interact(async () => {
      const box = canvasElement.querySelector<HTMLElement>('[data-box]')!
      const row = rowOf(canvasElement)
      await expectArrows(canvasElement, false, false)
      await expect(wholeTabs(canvasElement, row)).toHaveLength(MANY.length)
      box.style.inlineSize = '320px'
      await waitFor(() => {
        expect(coversOf(canvasElement).end.dataset.shown).toBe('false')
        expect(wholeTabs(canvasElement, row)).toContain('Hidden')
      })
      await expect(row.scrollLeft).toBeGreaterThan(0)
    })
  }),
})

/** A page with no tabs has no empty navigation row. */
export const NoTabs = meta.story({
  name: 'No tabs',
  tags: HIDDEN,
  args: { tabs: [] },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole('navigation')).toBeNull()
  },
})
