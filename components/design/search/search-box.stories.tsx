import { useEffect, useState, type ReactNode } from 'react'
import { expect, fireEvent, fn, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { SearchBox, type SearchSuggestion } from '@/components/design/search/search-box'
import {
  boxOf,
  byTheme,
  expectTapArea,
  hoverWithMouse,
  isCoarsePointer,
} from '@/components/design/story/play'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { StateTable } from '@/components/design/story/state-table'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const meta = preview.meta({
  title: 'Molecules/Search box',
  component: SearchBox,
  args: { action: '/search' },
  decorators: [
    (Story, { parameters }) =>
      parameters.table ? (
        <Story />
      ) : (
        <div style={{ inlineSize: 480, maxInlineSize: '100%' }}>
          <Story />
        </div>
      ),
  ],
})

const FILL = ['rgb(229, 235, 238)', 'rgb(42, 50, 54)'] as const
const FILL_HOVER = ['rgb(219, 228, 233)', 'rgb(51, 61, 66)'] as const
const TEXT = ['rgb(24, 28, 31)', 'rgb(238, 241, 243)'] as const
const MUTED = ['rgb(92, 108, 116)', 'rgb(139, 162, 173)'] as const
const FOCUS = ['rgb(1, 102, 141)', 'rgb(2, 185, 251)'] as const

/** The pill that carries the fill and the focus ring: the form. */
function pillOf(input: HTMLElement) {
  return input.closest('form')!
}

/** The Clear button, found by its name even while it is hidden. */
function clearOf(input: HTMLElement) {
  return pillOf(input).querySelector<HTMLButtonElement>('button')!
}

/**
 * Whether a style rule turns the browser's own clear button off. Chromium reports the pseudo
 * element's style as the input's own, so the rule is looked for in the stylesheets instead.
 */
function hidesBrowserClear() {
  const hidden = (rules: CSSRuleList): boolean =>
    [...rules].some(
      (rule) =>
        (rule instanceof CSSStyleRule &&
          rule.selectorText.includes('::-webkit-search-cancel-button') &&
          rule.style.display === 'none') ||
        ('cssRules' in rule && hidden((rule as CSSGroupingRule).cssRules)),
    )
  return [...document.styleSheets].some((sheet) => hidden(sheet.cssRules))
}

function fontSize() {
  return isCoarsePointer() ? '16px' : '14px'
}
function height() {
  return isCoarsePointer() ? 48 : 40
}

/** The logo at the pill's start: 24px and 8px in on a 40px pill, 32px and 9px in on a 48px one. */
async function expectLogo(pill: HTMLElement) {
  const logo = pill.querySelector('img')!
  const box = logo.getBoundingClientRect()
  const pillBox = pill.getBoundingClientRect()
  const size = isCoarsePointer() ? 32 : 24
  await expect(Math.round(box.width)).toBe(size)
  await expect(Math.round(box.height)).toBe(size)
  await expect(Math.round(box.left - pillBox.left)).toBe(isCoarsePointer() ? 9 : 8)
  await expect(Math.round(box.top - pillBox.top)).toBe(Math.round((pillBox.height - size) / 2))
}

/**
 * A search box with nothing in it. A 40px pill (48px on a touch screen) with the logo 8px
 * from its edge (9px on a touch screen), the placeholder centered, and no Clear button.
 *
 * @summary an empty search box showing its placeholder
 */
export const Empty = meta.story({
  tags: HIDDEN,
  play: async ({ canvas }) => {
    const input = canvas.getByRole('searchbox', { name: 'Search Reddit' })
    const pill = pillOf(input)
    await expect(boxOf(pill).height).toBe(height())
    await expect(getComputedStyle(pill).borderRadius).toBe(isCoarsePointer() ? '24px' : '20px')
    await expect(getComputedStyle(pill).backgroundColor).toBe(byTheme(...FILL))
    await expect(getComputedStyle(pill).borderTopWidth).toBe('0px')
    await expect(getComputedStyle(pill).boxShadow).toBe('none')
    await expect(getComputedStyle(input).fontSize).toBe(fontSize())
    await expect(getComputedStyle(input).lineHeight).toBe('20px')
    await expect(getComputedStyle(input).paddingLeft).toBe(isCoarsePointer() ? '50px' : '40px')
    await expect(getComputedStyle(input, '::placeholder').color).toBe(byTheme(...MUTED))
    await expect(getComputedStyle(input, '::placeholder').opacity).toBe('1')
    await expect(getComputedStyle(input).textAlign).toBe('center')
    await expectLogo(pill)
    await expect(pill.firstElementChild!.querySelector('svg')).toBeNull()
    await expect(getComputedStyle(clearOf(input)).display).toBe('none')
  },
})

/**
 * A search box with text from the start. Text begins 42px from the edge, in the text color, and
 * the Clear button is showing, with no script needed.
 *
 * @summary a search box holding a query, with Clear showing
 */
export const Filled = meta.story({
  tags: HIDDEN,
  args: { defaultValue: 'mechanical keyboards' },
  play: async ({ canvas }) => {
    const input = canvas.getByRole('searchbox', { name: 'Search Reddit' })
    const pill = pillOf(input)
    const clear = clearOf(input)
    const pillBox = pill.getBoundingClientRect()
    const clearBox = clear.getBoundingClientRect()
    await expect(input).toHaveValue('mechanical keyboards')
    await expect(getComputedStyle(input).color).toBe(byTheme(...TEXT))
    await expect(getComputedStyle(input).textAlign).toBe('start')
    await expect(getComputedStyle(clear).display).not.toBe('none')
    const icon = pill.querySelector('svg')!
    await expect(pill.querySelector('img')).toBeNull()
    await expect(Math.round(icon.getBoundingClientRect().left - pillBox.left)).toBe(18)
    await expect(Math.round(icon.getBoundingClientRect().width)).toBe(16)
    await expect(getComputedStyle(icon).color).toBe(byTheme(...TEXT))
    await expect(getComputedStyle(input).paddingLeft).toBe('42px')
    await expect(Math.round(clearBox.width)).toBe(32)
    await expect(Math.round(clearBox.height)).toBe(32)
    await expect(getComputedStyle(clear).borderRadius).toBe('50%')
    await expect(Math.round(pillBox.right - (clearBox.left + clearBox.width / 2))).toBe(25)
    await expect(getComputedStyle(clear.querySelector('svg')!).color).toBe(byTheme(...MUTED))
    await expect(Math.round(clear.querySelector('svg')!.getBoundingClientRect().width)).toBe(16)
    await expectTapArea(clear)
  },
})

/**
 * Text longer than the box. It ends in an ellipsis before the Clear button, and the pill keeps
 * its height.
 *
 * @summary a search box with a query too long to fit
 */
export const LongText = meta.story({
  name: 'Long text',
  tags: HIDDEN,
  args: {
    defaultValue: 'the best mechanical keyboards for programmers who type all day long',
  },
  decorators: [
    (Story) => (
      <div style={{ inlineSize: 240 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas }) => {
    const input = canvas.getByRole('searchbox', { name: 'Search Reddit' })
    const clear = clearOf(input)
    await expect(boxOf(pillOf(input)).width).toBe(240)
    await expect(boxOf(pillOf(input)).height).toBe(height())
    await expect(getComputedStyle(input).textOverflow).toBe('ellipsis')
    await expect(input.scrollWidth).toBeGreaterThan(input.clientWidth)
    const textEnd =
      input.getBoundingClientRect().right - parseFloat(getComputedStyle(input).paddingRight)
    await expect(textEnd).toBeLessThanOrEqual(clear.getBoundingClientRect().left)
  },
})

/** The hovered box takes the darker fill. */
export const Hover = meta.story({
  tags: HIDDEN,
  play: async ({ canvas }) => {
    const input = canvas.getByRole('searchbox')
    if (!(await hoverWithMouse(input))) return
    await waitFor(() =>
      expect(getComputedStyle(pillOf(input)).backgroundColor).toBe(byTheme(...FILL_HOVER)),
    )
  },
})

/** The box reached with the Tab key: a 2px ring 2px off the pill, and the placeholder moved to the start. */
export const Focused = meta.story({
  tags: HIDDEN,
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole('searchbox')
    await userEvent.tab()
    await expect(input).toHaveFocus()
    const pill = getComputedStyle(pillOf(input))
    await expect(pill.outlineStyle).toBe('solid')
    await expect(pill.outlineWidth).toBe('2px')
    await expect(pill.outlineOffset).toBe('2px')
    await expect(pill.outlineColor).toBe(byTheme(...FOCUS))
    await expect(getComputedStyle(input).textAlign).toBe('start')
  },
})

/** Typing shows the text and the Clear button, and leaves the browser's own X off. */
export const Typing = meta.story({
  tags: HIDDEN,
  args: { onQueryChange: undefined },
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole('searchbox')
    const clear = clearOf(input)
    await expect(getComputedStyle(clear).display).toBe('none')
    await expectLogo(pillOf(input))
    await userEvent.type(input, 'keyboards')
    await expectLogo(pillOf(input))
    await expect(input).toHaveValue('keyboards')
    await expect(getComputedStyle(input).color).toBe(byTheme(...TEXT))
    await expect(getComputedStyle(input).textAlign).toBe('start')
    await expect(getComputedStyle(clear).display).not.toBe('none')
    await expect(hidesBrowserClear()).toBe(true)
  },
})

/** Pressing Clear empties the box, keeps focus in it, and hides the Clear button. */
export const Clearing = meta.story({
  tags: HIDDEN,
  args: { defaultValue: 'mechanical keyboards' },
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole('searchbox')
    await userEvent.click(canvas.getByRole('button', { name: 'Clear search' }))
    await expect(input).toHaveValue('')
    await expect(input).toHaveFocus()
    await expect(getComputedStyle(clearOf(input)).display).toBe('none')
  },
})

/** Clear reached with Tab and pressed with Enter. The ring is on Clear, not on the pill. */
export const ClearKeyboard = meta.story({
  name: 'Clear by keyboard',
  tags: HIDDEN,
  args: { defaultValue: 'mechanical keyboards' },
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole('searchbox')
    const clear = canvas.getByRole('button', { name: 'Clear search' })
    await userEvent.tab()
    await userEvent.tab()
    await expect(clear).toHaveFocus()
    await expect(getComputedStyle(clear).outlineStyle).toBe('solid')
    await expect(getComputedStyle(clear).outlineColor).toBe(byTheme(...FOCUS))
    await expect(getComputedStyle(pillOf(input)).outlineStyle).toBe('none')
    await userEvent.keyboard('{Enter}')
    await expect(input).toHaveValue('')
    await expect(input).toHaveFocus()
    await expect(getComputedStyle(clear).display).toBe('none')
  },
})

/** Enter sends the text under the field's name. */
export const Submit = meta.story({
  tags: HIDDEN,
  render: function Render(args) {
    const [sent, setSent] = useState('none')
    return (
      <div
        onSubmit={(event) => {
          event.preventDefault()
          setSent(String(new FormData(event.target as HTMLFormElement).get('q')))
        }}
      >
        <SearchBox {...args} />
        <output>{sent}</output>
      </div>
    )
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('searchbox'), 'keyboards{Enter}')
    await expect(canvas.getByRole('status')).toHaveTextContent('keyboards')
  },
})

/** Empty, filled and long text side by side. */
export const AllStates = meta.story({
  name: 'All states',
  tags: ['!manifest'],
  parameters: { layout: 'padded', table: true },
  render: () => {
    const cells = [
      { label: 'Empty', props: {} },
      { label: 'Filled', props: { defaultValue: 'mechanical keyboards' } },
      {
        label: 'Long text',
        props: { defaultValue: 'the best mechanical keyboards for programmers who type all day' },
      },
    ]
    return (
      <StateTable
        columns={cells.map((cell) => cell.label)}
        note="Gray pill, 20px corners. Clear shows once there is text."
        rows={[
          {
            label: 'Search box',
            cells: cells.map((cell) => (
              <div key={cell.label} style={{ inlineSize: 240 }}>
                <SearchBox action="/search" {...cell.props} />
              </div>
            )),
          },
        ]}
        title="Search box"
      />
    )
  },
})

const SURFACE = ['rgb(255, 255, 255)', 'rgb(14, 17, 19)'] as const
const DIVIDER = ['rgba(0, 0, 0, 0.2)', 'rgba(255, 255, 255, 0.2)'] as const
const SURFACE_HOVER = ['rgb(246, 248, 249)', 'rgb(24, 28, 31)'] as const
const TEXT_BODY = ['rgb(51, 61, 66)', 'rgb(183, 202, 212)'] as const
const MARK_NSFW = ['rgb(178, 0, 127)', 'rgb(253, 174, 218)'] as const

const COMMUNITIES: SearchSuggestion[] = [
  { href: '/r/PlantClinic', name: 'PlantClinic', src: sampleAvatar(1), detail: '105K members' },
  { href: '/r/houseplants', name: 'houseplants', src: sampleAvatar(2), detail: '2.1M members' },
  { href: '/r/succulents', name: 'succulents', src: sampleAvatar(3), detail: '412K members' },
  { href: '/r/plants', name: 'plants', src: sampleAvatar(4) },
  { href: '/r/IndoorGarden', name: 'IndoorGarden', src: sampleAvatar(1), detail: '98K members' },
  { href: '/r/plantclinic_jp', name: 'plantclinic_jp', color: '#ff4500', detail: '3.4K members' },
  { href: '/r/PlantedTank', name: 'PlantedTank', src: sampleAvatar(2), detail: '184K members' },
]

const MANY: SearchSuggestion[] = Array.from({ length: 20 }, (_, index) => ({
  href: `/r/plants${index}`,
  name: `plants${index}`,
  src: sampleAvatar(3),
  detail: `${index + 1}K members`,
}))

/** Room for the open list, and no form leaving the story. */
const frame = [
  (Story: () => ReactNode) => (
    <div onSubmit={(event) => event.preventDefault()} style={{ minBlockSize: 520 }}>
      <Story />
    </div>
  ),
]

function isWide() {
  return matchMedia('(width >= 768px)').matches
}

function sheetOf(canvas: { getByRole: (role: string) => HTMLElement }) {
  return canvas.getByRole('listbox').parentElement!
}

/** Stops a row's link from leaving the story, whatever opens it. */
function stopNavigation(canvasElement: HTMLElement) {
  canvasElement.addEventListener('click', (event) => event.preventDefault(), true)
}

/**
 * Where the rows put their picture and text. From 768px the list is a panel and the picture's
 * center is 25px from its outer edge and the text 49px; below, the rows sit under the pill and
 * the center is 16px from its edge and the text 40px.
 */
function expectColumns(option: HTMLElement, edge: number, wide: boolean) {
  const lead = option.firstElementChild!.getBoundingClientRect()
  const text = option.lastElementChild!.getBoundingClientRect()
  expect(Math.round(lead.left + lead.width / 2 - edge)).toBe(wide ? 25 : 16)
  expect(Math.round(text.left - edge)).toBe(wide ? 49 : 40)
}

/**
 * The list open on a query, with a Search for row and seven communities: two lines for most, one
 * for a community with no member count, and Reddit's "r/" icon for the one with no picture. From
 * 768px it is one panel with the field, over the page; below, the rows sit under the gray pill.
 *
 * @summary a search box with its list of suggestions open
 */
export const Suggestions = meta.story({
  args: { defaultOpen: true, defaultValue: 'plant', suggestions: COMMUNITIES },
  decorators: frame,
  play: async ({ canvas }) => {
    const input = canvas.getByRole('combobox', { name: 'Search Reddit' })
    const options = canvas.getAllByRole('option')
    await expectLogo(pillOf(input))
    const wide = isWide()
    const pill = pillOf(input)
    const sheet = sheetOf(canvas)
    const pillBox = pill.getBoundingClientRect()
    await expect(options).toHaveLength(8)
    await expect(input).toHaveAttribute('aria-expanded', 'true')
    await expect(canvas.getByRole('status')).toHaveTextContent('7 communities')
    await expect(options[0]!).toHaveAccessibleName('Search for "plant"')
    await expect(boxOf(options[1]!).height).toBe(48)
    await expect(boxOf(options[0]!).height).toBe(wide ? 48 : 40)
    await expect(boxOf(options[4]!).width).toBe(boxOf(sheet).width - (wide ? 2 : 0))
    expectColumns(options[1]!, wide ? sheet.getBoundingClientRect().left : pillBox.left, wide)
    expectColumns(options[0]!, wide ? sheet.getBoundingClientRect().left : pillBox.left, wide)
    const name = canvas.getByText('r/PlantClinic')
    await expect(getComputedStyle(name).color).toBe(byTheme(...TEXT_BODY))
    await expect(getComputedStyle(name).fontSize).toBe('14px')
    await expect(getComputedStyle(name).lineHeight).toBe('20px')
    await expect(getComputedStyle(canvas.getByText('105K members')).fontSize).toBe('12px')
    await expect(getComputedStyle(canvas.getByText('105K members')).color).toBe(byTheme(...MUTED))
    await expect(getComputedStyle(canvas.getByText(/^Search for/)).color).toBe(byTheme(...TEXT))
    if (wide) {
      const sheetStyle = getComputedStyle(sheet)
      await expect(sheetStyle.backgroundColor).toBe(byTheme(...SURFACE))
      await expect(sheetStyle.borderTopColor).toBe(byTheme(...DIVIDER))
      await expect(sheetStyle.borderTopWidth).toBe('1px')
      await expect(sheetStyle.borderRadius).toBe(isCoarsePointer() ? '24px' : '20px')
      await expect(sheetStyle.boxShadow).toBe('none')
      await expect(getComputedStyle(pill).outlineStyle).toBe('none')
      await expect(Math.round(sheet.getBoundingClientRect().left - pillBox.left)).toBe(-1)
      await expect(Math.round(sheet.getBoundingClientRect().width - pillBox.width)).toBe(2)
      const head = options[0]!.getBoundingClientRect().top - pillBox.top
      await expect(Math.round(head)).toBe(height() + 1)
      await expect(getComputedStyle(canvas.getByRole('listbox')).borderTopWidth).toBe('1px')
    } else {
      await expect(getComputedStyle(pill).backgroundColor).toBe(byTheme(...FILL))
      await expect(getComputedStyle(sheet).position).toBe('static')
      await expect(Math.round(options[0]!.getBoundingClientRect().top - pillBox.bottom)).toBe(8)
      await expect(getComputedStyle(sheet).borderTopWidth).toBe('0px')
    }
  },
})

/** A query with no community: the Search for row is all there is, and the status says so. */
export const NothingFound = meta.story({
  name: 'Nothing found',
  args: { defaultOpen: true, defaultValue: 'zzqx', suggestions: [] },
  decorators: frame,
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole('option')).toHaveLength(1)
    await expect(canvas.getByRole('option')).toHaveAccessibleName('Search for "zzqx"')
    await expect(canvas.getByRole('status')).toHaveTextContent('No communities')
  },
})

/**
 * An NSFW community and a quarantined one: text marks after the name, part of the row's name.
 * In the 320px box, names and typed text longer than the row end in an ellipsis on one line, and
 * the marks stay whole.
 */
export const Marks = meta.story({
  name: 'Marks and long names',
  args: {
    defaultOpen: true,
    defaultValue: 'a question about growing plants indoors through a long, dark winter',
    suggestions: [
      {
        href: '/r/plantpics_18plus',
        name: 'plantpics_18plus',
        src: sampleAvatar(2),
        detail: '12K members',
        nsfw: true,
      },
      {
        href: '/r/plantconspiracy',
        name: 'plantconspiracy',
        src: sampleAvatar(3),
        detail: '8.8K members',
        quarantined: true,
      },
      { href: '/r/plants', name: 'plants', src: sampleAvatar(4), detail: '1.4M members' },
      {
        href: '/r/AVeryLongCommunityNameThatDoesNotFitInTheRow',
        name: 'AVeryLongCommunityNameThatDoesNotFitInTheRow',
        src: sampleAvatar(4),
        detail: 'A very long second line that does not fit in the row either, 1.2M members',
        nsfw: true,
      },
    ],
  },
  decorators: [
    (Story: () => ReactNode) => (
      <div
        onSubmit={(event) => event.preventDefault()}
        style={{ inlineSize: 320, minBlockSize: 320 }}
      >
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas }) => {
    const nsfw = canvas.getByRole('option', { name: 'r/plantpics_18plus NSFW 12K members' })
    const quarantined = canvas.getByRole('option', {
      name: 'r/plantconspiracy Quarantined 8.8K members',
    })
    await expect(getComputedStyle(within(nsfw, 'NSFW')).color).toBe(byTheme(...MARK_NSFW))
    await expect(getComputedStyle(within(nsfw, 'NSFW')).fontSize).toBe('12px')
    await expect(getComputedStyle(within(quarantined, 'Quarantined')).color).toBe(byTheme(...MUTED))
    await expect(boxOf(nsfw).height).toBe(48)
    for (const [row, mark] of [
      [nsfw, 'NSFW'],
      [quarantined, 'Quarantined'],
    ] as const) {
      const name = [...row.querySelectorAll<HTMLElement>('span')].find(
        (element) => element.children.length === 0 && element.textContent?.startsWith('r/'),
      )!
      await expect(Math.abs(baselineOf(name) - baselineOf(within(row, mark)))).toBeLessThan(0.5)
    }

    for (const option of canvas.getAllByRole('option')) {
      await expect(boxOf(option).height).toBeLessThanOrEqual(48)
    }
    const ellipsized = (text: HTMLElement) =>
      getComputedStyle(text).textOverflow === 'ellipsis' && text.scrollWidth > text.clientWidth
    await expect(ellipsized(canvas.getByText(/^Search for/))).toBe(true)
    await expect(ellipsized(canvas.getByText(/^r\/AVeryLong/))).toBe(true)
    await expect(ellipsized(canvas.getByText(/^A very long second line/))).toBe(true)
    const long = canvas.getByRole('option', { name: /^r\/AVeryLong/ })
    const longMark = within(long, 'NSFW')
    await expect(longMark.getBoundingClientRect().right).toBeLessThanOrEqual(
      long.getBoundingClientRect().right,
    )
    await expect(longMark.getBoundingClientRect().width).toBeGreaterThan(30)
  },
})

/** Where the text's baseline sits, read from a zero-size probe that rests on it. */
function baselineOf(element: HTMLElement) {
  const probe = document.createElement('span')
  probe.style.cssText = 'display:inline-block;inline-size:0;block-size:0'
  element.append(probe)
  const { bottom } = probe.getBoundingClientRect()
  probe.remove()
  return bottom
}

function within(row: HTMLElement, text: string) {
  return [...row.querySelectorAll<HTMLElement>('span')]
    .filter((element) => element.children.length === 0 && element.textContent === text)
    .at(-1)!
}

/** Twenty rows: the list scrolls inside the panel and the text row stays put. */
export const TallList = meta.story({
  name: 'Tall list',
  args: { defaultOpen: true, defaultValue: 'plants', suggestions: MANY },
  decorators: frame,
  play: async ({ canvas }) => {
    const list = canvas.getByRole('listbox')
    const input = canvas.getByRole('combobox')
    await expect(canvas.getAllByRole('option')).toHaveLength(21)
    await expect(getComputedStyle(list).overscrollBehaviorY).toBe('contain')
    if (isWide()) {
      await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight)
      await expect(getComputedStyle(list).overflowY).toBe('auto')
      await expect(list.parentElement!.getBoundingClientRect().height).toBeLessThanOrEqual(
        innerHeight - 72,
      )
      const top = input.getBoundingClientRect().top
      list.scrollTop = 400
      await expect(input.getBoundingClientRect().top).toBe(top)
    }
  },
})

/** Typing opens the list, announces the count, and leaves everything under the box where it was. */
export const TypingOpens = meta.story({
  name: 'Typing opens',
  tags: HIDDEN,
  args: { suggestions: COMMUNITIES },
  render: (args) => (
    <div>
      <SearchBox {...args} />
      <p id="below">Posts under the box</p>
    </div>
  ),
  decorators: frame,
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole('combobox')
    const below = canvas.getByText('Posts under the box')
    await expect(canvas.queryByRole('listbox')).toBeNull()
    await expect(input).toHaveAttribute('aria-expanded', 'false')
    const top = below.getBoundingClientRect().top
    const iconLeft = pillOf(input).querySelector('img')!.getBoundingClientRect().left
    const inputTop = input.getBoundingClientRect().top
    await userEvent.type(input, 'plant')
    await expect(canvas.getByRole('listbox')).toBeVisible()
    await expect(input).toHaveAttribute('aria-expanded', 'true')
    await expect(canvas.getByRole('status')).toHaveTextContent('7 communities')
    if (isWide()) {
      await expect(below.getBoundingClientRect().top).toBe(top)
      await expect(pillOf(input).querySelector('img')!.getBoundingClientRect().left).toBe(iconLeft)
      await expect(input.getBoundingClientRect().top).toBe(inputTop)
    }
  },
})

/** Arrow keys mark rows and wrap through the plain field; Enter opens the marked one. */
export const ArrowKeys = meta.story({
  name: 'Arrow keys',
  tags: HIDDEN,
  args: { defaultValue: 'plant', suggestions: COMMUNITIES },
  decorators: frame,
  play: async ({ canvas, canvasElement, userEvent }) => {
    stopNavigation(canvasElement)
    const input = canvas.getByRole('combobox')
    await userEvent.click(input)
    const options = canvas.getAllByRole('option')
    const marked = () => input.getAttribute('aria-activedescendant')
    await userEvent.keyboard('{ArrowDown}')
    await expect(marked()).toBe(options[0]!.id)
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    await expect(marked()).toBe(options[2]!.id)
    await expect(options[2]!).toHaveAttribute('aria-selected', 'true')
    await expect(getComputedStyle(options[2]!).backgroundColor).toBe(byTheme(...SURFACE_HOVER))
    await expect(input).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}')
    await expect(marked()).toBe(options[7]!.id)
    await expect(options[7]!.getBoundingClientRect().bottom).toBeLessThanOrEqual(innerHeight)
    await userEvent.keyboard('{ArrowDown}')
    await expect(marked()).toBeNull()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    const clicked = new Promise<string>((resolve) =>
      canvasElement.addEventListener(
        'click',
        (event) => resolve((event.target as HTMLElement).id),
        {
          once: true,
        },
      ),
    )
    await userEvent.keyboard('{Enter}')
    await expect(await clicked).toBe(options[1]!.id)
  },
})

/** Three presses of ArrowDown: the third option is marked, with the field still focused. */
export const MarkedRow = meta.story({
  name: 'Marked row',
  tags: HIDDEN,
  args: { defaultValue: 'plant', suggestions: COMMUNITIES },
  decorators: frame,
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole('combobox')
    await userEvent.click(input)
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')
    const options = canvas.getAllByRole('option')
    await expect(options[2]!).toHaveAttribute('aria-selected', 'true')
    await expect(input.getAttribute('aria-activedescendant')).toBe(options[2]!.id)
    await expect(input).toHaveFocus()
  },
})

/** The first Escape closes the list and keeps the text; the second clears the text. */
export const EscapeTwice = meta.story({
  name: 'Escape twice',
  tags: HIDDEN,
  args: { onQueryChange: fn(), suggestions: COMMUNITIES },
  decorators: frame,
  play: async ({ args, canvas, userEvent }) => {
    const input = canvas.getByRole('combobox')
    await userEvent.type(input, 'plant')
    const spy = args.onQueryChange as ReturnType<typeof fn>
    spy.mockClear()
    await userEvent.keyboard('{Escape}')
    await expect(canvas.queryByRole('listbox')).toBeNull()
    await expect(input).toHaveValue('plant')
    await expect(spy).not.toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    await expect(input).toHaveValue('')
    await expect(input).toHaveFocus()
    await expect(spy).toHaveBeenCalledTimes(1)
    await expect(spy).toHaveBeenCalledWith('')
  },
})

/** Tab closes the list and moves on. */
export const TabCloses = meta.story({
  name: 'Tab closes',
  tags: HIDDEN,
  args: { defaultValue: 'plant', suggestions: COMMUNITIES },
  decorators: frame,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('combobox'))
    await expect(canvas.getByRole('listbox')).toBeVisible()
    await userEvent.tab()
    await expect(canvas.queryByRole('listbox')).toBeNull()
  },
})

/** Pressing a row closes the list and keeps focus in the field. */
export const ClickRow = meta.story({
  name: 'Click a row',
  tags: HIDDEN,
  args: { defaultValue: 'plant', suggestions: COMMUNITIES },
  decorators: frame,
  play: async ({ canvas, canvasElement, userEvent }) => {
    stopNavigation(canvasElement)
    const input = canvas.getByRole('combobox')
    await userEvent.click(input)
    await userEvent.click(canvas.getByRole('option', { name: /r\/succulents/ }))
    await expect(canvas.queryByRole('listbox')).toBeNull()
    await expect(input).toHaveFocus()
  },
})

/** A press anywhere outside the box closes the list. */
export const PressOutside = meta.story({
  name: 'Press outside',
  tags: HIDDEN,
  args: { defaultValue: 'plant', suggestions: COMMUNITIES },
  render: (args) => (
    <div>
      <SearchBox {...args} />
      <p style={{ marginBlockStart: 400 }}>Elsewhere on the page</p>
    </div>
  ),
  decorators: frame,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('combobox'))
    await expect(canvas.getByRole('listbox')).toBeVisible()
    await userEvent.click(canvas.getByText('Elsewhere on the page'))
    await expect(canvas.queryByRole('listbox')).toBeNull()
  },
})

/** Stands for a page that gets its answer later: the story sends the `answer` event to deliver it. */
function SlowPage(args: { suggestions: SearchSuggestion[] }) {
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>(args.suggestions.slice(0, 2))
  useEffect(() => {
    const answer = () => setSuggestions(args.suggestions)
    document.addEventListener('answer', answer)
    return () => document.removeEventListener('answer', answer)
  }, [args.suggestions])
  return <SearchBox action="/search" suggestions={suggestions} />
}

/** The page's answer arrives later: what was typed and the marked community stay. */
export const SlowAnswer = meta.story({
  name: 'Slow answer',
  tags: HIDDEN,
  args: { suggestions: COMMUNITIES },
  render: (args) => <SlowPage suggestions={args.suggestions!} />,
  decorators: frame,
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole('combobox')
    await userEvent.type(input, 'plant')
    await expect(canvas.getAllByRole('option')).toHaveLength(3)
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    const marked = input.getAttribute('aria-activedescendant')
    await expect(canvas.getByRole('option', { selected: true })).toHaveTextContent('r/PlantClinic')
    document.dispatchEvent(new Event('answer'))
    await waitFor(() => expect(canvas.getAllByRole('option')).toHaveLength(8))
    await expect(input).toHaveValue('plant')
    await expect(canvas.getByRole('option', { selected: true })).toHaveTextContent('r/PlantClinic')
    await expect(input.getAttribute('aria-activedescendant')).not.toBeNull()
    await expect(marked).not.toBeNull()
  },
})

/** A form reset puts the first text back, closes the list and tells the page. */
export const FormReset = meta.story({
  name: 'Form reset',
  tags: HIDDEN,
  args: {
    children: <button type="reset">Reset</button>,
    defaultValue: 'plant',
    onQueryChange: fn(),
    suggestions: COMMUNITIES,
  },
  decorators: frame,
  play: async ({ args, canvas, userEvent }) => {
    const input = canvas.getByRole('combobox')
    await userEvent.type(input, 's')
    await expect(canvas.getByRole('listbox')).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Reset' }))
    await expect(input).toHaveValue('plant')
    await waitFor(() => expect(args.onQueryChange).toHaveBeenLastCalledWith('plant'))
    await expect(canvas.queryByRole('listbox')).toBeNull()
  },
})

/**
 * The "Search for" row sends the form, keeping a fragment on its address. With a modifier key the
 * press is the browser's, so the form is not sent.
 */
export const SearchRowPress = meta.story({
  name: 'Press the search row',
  tags: HIDDEN,
  args: { action: '/search?old=1#results', defaultValue: 'plant', suggestions: COMMUNITIES },
  decorators: frame,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const input = canvas.getByRole('combobox')
    const sent = fn()
    canvasElement.querySelector('form')!.addEventListener('submit', (event) => {
      event.preventDefault()
      sent()
    })
    // Keeps the browser from opening a tab for the modified click.
    canvasElement.addEventListener('click', (event) => event.preventDefault())
    await userEvent.click(input)
    const row = () => canvas.getAllByRole('option')[0]!
    await expect(row()).toHaveAttribute('href', '/search?q=plant#results')
    await fireEvent.click(row(), { ctrlKey: true })
    await expect(sent).not.toHaveBeenCalled()
    await expect(canvas.getByRole('listbox')).toBeVisible()
    await userEvent.click(row())
    await expect(sent).toHaveBeenCalledTimes(1)
    await expect(canvas.queryByRole('listbox')).toBeNull()
  },
})

/**
 * Inside a community: the magnifier, a chip with the community's picture and name, and a
 * placeholder naming where the search goes. The chip removes the scope.
 *
 * @summary a search box limited to one community
 */
export const Community = meta.story({
  args: { scope: { name: 'nfl', icon: sampleAvatar(1) }, onRemoveScope: fn() },
  play: async ({ args, canvas }) => {
    const input = canvas.getByRole('searchbox', { name: 'Search in r/nfl' })
    const chip = canvas.getByRole('button', {
      name: 'Remove r/nfl filter and expand search to all of Reddit',
    })
    await expect(boxOf(pillOf(input)).height).toBe(height())
    await expect(boxOf(chip).height).toBe(32)
    // No fill of its own, so the pill shows through, inside a thin outline.
    await expect(getComputedStyle(chip).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expect(getComputedStyle(chip).borderTopWidth).toBe('1px')
    await expect(getComputedStyle(chip).borderTopColor).toBe(
      byTheme('rgba(0, 0, 0, 0.2)', 'rgba(255, 255, 255, 0.2)'),
    )
    await expectTapArea(chip)
    await expect(input.getBoundingClientRect().left).toBeGreaterThanOrEqual(
      chip.getBoundingClientRect().right,
    )
    await expect(pillOf(input).querySelector('img[src*="logo"]')).toBeNull()
    await expect(args.onRemoveScope).not.toHaveBeenCalled()
  },
})

/**
 * The longest community name on a narrow box: the name truncates, and the field keeps its room.
 *
 * @summary a scoped search box with a long community name
 */
export const CommunityLongName = meta.story({
  tags: HIDDEN,
  args: { scope: { name: 'AbcdefghijklmnopqrstU' } },
  decorators: [
    (Story) => (
      <div style={{ inlineSize: 260, maxInlineSize: '100%' }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas }) => {
    const input = canvas.getByRole('searchbox')
    const name = canvas.getByText('r/AbcdefghijklmnopqrstU')
    await expect(name.scrollWidth).toBeGreaterThan(name.clientWidth)
    await expect(input.getBoundingClientRect().right).toBeLessThanOrEqual(
      pillOf(input).getBoundingClientRect().right,
    )
    await expect(boxOf(input).width).toBeGreaterThan(80)
  },
})

/**
 * Backspace in an empty field removes the scope, and focus stays in the field.
 *
 * @summary removing the community with the keyboard
 */
export const CommunityRemoval = meta.story({
  tags: HIDDEN,
  args: { scope: { name: 'nfl' }, onRemoveScope: fn() },
  play: async ({ args, canvas, userEvent }) => {
    const input = canvas.getByRole('searchbox')
    await userEvent.type(input, 'a{Backspace}')
    await expect(args.onRemoveScope).not.toHaveBeenCalled()
    await userEvent.type(input, '{Backspace}')
    await expect(args.onRemoveScope).toHaveBeenCalledTimes(1)
    await userEvent.tab({ shift: true })
    await userEvent.keyboard('{Enter}')
    await expect(args.onRemoveScope).toHaveBeenCalledTimes(2)
    await expect(input).toHaveFocus()
  },
})
