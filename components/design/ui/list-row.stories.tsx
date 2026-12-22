import type { ReactNode } from 'react'
import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { boxOf, byTheme, expectApprovedLook } from '@/components/design/story/play'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { Button } from '@/components/design/ui/button'
import { ListRow, ListRows } from '@/components/design/ui/list-row'
import { ListRowSkeleton } from '@/components/design/ui/list-row-skeleton'

const TEXT_BODY = ['rgb(51, 61, 66)', 'rgb(183, 202, 212)'] as const
const TEXT_2 = ['rgb(92, 108, 116)', 'rgb(139, 162, 173)'] as const

const ONE_LINE = 'Houseplants, propagation and the odd repotting disaster.'
const THREE_LINES =
  'A place for people who grow plants indoors: show your collection, ask why a leaf is turning yellow, trade cuttings, share light and watering setups, and post the repotting disasters that taught you something along the way. Beginners are welcome here.'

/** A column of rows, as wide as `width`. */
function Column({ children, width = 732 }: { children: ReactNode; width?: number }) {
  return <div style={{ maxInlineSize: '100%', inlineSize: width }}>{children}</div>
}

/** The Join column: every action is at least 65.6px wide so the buttons line up. */
function Cell({ children }: { children: ReactNode }) {
  return <span style={{ display: 'grid', minInlineSize: 65.6 }}>{children}</span>
}

const joined = (
  <Cell>
    <Button size="sm" variant="outlined">
      Joined
    </Button>
  </Cell>
)

async function picturesLoaded(canvasElement: HTMLElement) {
  for (const picture of canvasElement.querySelectorAll('img')) {
    await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
  }
}

/** From 768px the one-line description fits; on a phone it can wrap to more lines. */
function expectHeight(actual: number, wide: number) {
  return innerWidth >= 768 ? expect(actual).toBe(wide) : expect(actual).toBeGreaterThanOrEqual(wide)
}

function rowOf(canvasElement: HTMLElement) {
  return canvasElement.querySelector('li')!
}

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Molecules/List row',
  component: ListRow,
  parameters: { layout: 'fullscreen' },
  render: (args) => (
    <Column>
      <ListRows>
        <ListRow {...args} />
      </ListRows>
    </Column>
  ),
  args: {
    actions: joined,
    description: ONE_LINE,
    href: '/r/fernclub',
    name: 'r/fernclub',
    src: sampleAvatar(1),
  },
})

/** A community with a one-line description: a 40px round picture, the name and the Joined button. */
export const OneLine = meta.story({
  name: 'One-line description',
  tags: HIDDEN,
  play: async ({ canvas, canvasElement }) => {
    await picturesLoaded(canvasElement)
    const row = rowOf(canvasElement)
    await expectHeight(boxOf(row).height, 56)
    await expect(boxOf(canvasElement.querySelector('img')!)).toEqual({ width: 40, height: 40 })
    const name = canvas.getByText('r/fernclub')
    await expect(getComputedStyle(name).color).toBe(byTheme(TEXT_BODY[0], TEXT_BODY[1]))
    await expect(getComputedStyle(name).fontWeight).toBe('600')
    await expect(getComputedStyle(name).fontSize).toBe('14px')
    const description = canvas.getByText(ONE_LINE)
    await expect(getComputedStyle(description).color).toBe(byTheme(TEXT_2[0], TEXT_2[1]))
    await expect(getComputedStyle(description).fontSize).toBe('12px')
    await expect(getComputedStyle(row).paddingTop).toBe('8px')
    await expect(getComputedStyle(row).paddingBottom).toBe('8px')
    await expect(getComputedStyle(row).paddingLeft).toBe('16px')
    await expect(getComputedStyle(row).paddingRight).toBe('16px')
    await expect(getComputedStyle(row).borderBottomWidth).toBe('0px')
    await expect(canvas.getByRole('link')).toHaveAttribute('href', '/r/fernclub')
    await expect(canvas.getByRole('button', { name: 'Joined' })).toBeVisible()
    await expectApprovedLook(canvasElement, 'list-row-one-line', { forcedStates: false })
  },
})

/** A long description stops at three lines. */
export const ThreeLines = meta.story({
  name: 'Three-line description',
  tags: HIDDEN,
  args: { description: THREE_LINES },
  play: async ({ canvas, canvasElement }) => {
    await picturesLoaded(canvasElement)
    await expect(boxOf(rowOf(canvasElement)).height).toBe(84)
    const description = canvas.getByText(THREE_LINES)
    await expect(getComputedStyle(description).webkitLineClamp).toBe('3')
    await expectApprovedLook(canvasElement, 'list-row-three-lines', { forcedStates: false })
  },
})

/** Without a description the name is centered beside the picture. */
export const NoDescription = meta.story({
  name: 'No description',
  tags: HIDDEN,
  args: { description: null },
  play: async ({ canvas, canvasElement }) => {
    await picturesLoaded(canvasElement)
    await expect(boxOf(rowOf(canvasElement)).height).toBe(56)
    const picture = canvasElement.querySelector('img')!.getBoundingClientRect()
    const name = canvas.getByText('r/fernclub').getBoundingClientRect()
    await expect(
      Math.abs(name.top + name.height / 2 - (picture.top + picture.height / 2)),
    ).toBeLessThan(1)
    await expectApprovedLook(canvasElement, 'list-row-no-description', { forcedStates: false })
  },
})

/** A person: no description, and the person icon shows when there is no picture. */
export const Person = meta.story({
  args: {
    actions: (
      <Cell>
        <Button size="sm">Follow</Button>
      </Cell>
    ),
    description: null,
    href: '/user/fernfan',
    name: 'u/fernfan',
    src: null,
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelector('img')).toBeNull()
    await expect(canvasElement.querySelector('svg')).not.toBeNull()
    await expect(canvas.getByRole('link')).toHaveAttribute('href', '/user/fernfan')
    await expectApprovedLook(canvasElement, 'list-row-person', { forcedStates: false })
  },
})

/** A custom feed: a details line sits between the name and the description. */
export const CustomFeed = meta.story({
  name: 'Custom feed',
  args: {
    actions: undefined,
    description: 'Everything green.',
    details: '12 communities · Private',
    href: '/user/fernfan/m/greenery',
    name: 'greenery',
    src: null,
  },
  play: async ({ canvas, canvasElement }) => {
    const details = canvas.getByText('12 communities · Private')
    await expect(getComputedStyle(details).color).toBe(byTheme(TEXT_2[0], TEXT_2[1]))
    await expect(boxOf(rowOf(canvasElement)).height).toBe(68)
    await expectApprovedLook(canvasElement, 'list-row-custom-feed', { forcedStates: false })
  },
})

/** A very long name is cut with an ellipsis in a 320px column, with the button still in view. */
export const LongName = meta.story({
  name: 'Very long name',
  tags: HIDDEN,
  args: { name: 'r/a_community_name_that_keeps_going_and_going_and_going' },
  render: (args) => (
    <Column width={320}>
      <ListRows>
        <ListRow {...args} />
      </ListRows>
    </Column>
  ),
  play: async ({ canvas, canvasElement }) => {
    await picturesLoaded(canvasElement)
    const row = rowOf(canvasElement)
    await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth)
    const button = canvas.getByRole('button', { name: 'Joined' })
    await expect(button).toBeVisible()
    await expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(
      row.getBoundingClientRect().right - 15.5,
    )
    await expectApprovedLook(canvasElement, 'list-row-long-name', { forcedStates: false })
  },
})

/** Without actions the link takes the whole row. */
export const NoActions = meta.story({
  name: 'No actions',
  tags: HIDDEN,
  args: { actions: undefined },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelector('button')).toBeNull()
    const link = canvas.getByRole('link').getBoundingClientRect()
    const row = rowOf(canvasElement).getBoundingClientRect()
    await expect(Math.round(row.right - link.right)).toBe(16)
    await expectApprovedLook(canvasElement, 'list-row-no-actions', { forcedStates: false })
  },
})

/** Two actions 8px apart, in a 375px column: nothing overflows and the link stays a tap target. */
export const TwoActionsOnPhone = meta.story({
  name: 'Two actions on a phone',
  args: {
    actions: (
      <>
        <Button size="sm" variant="outlined">
          + Multi
        </Button>
        {joined}
      </>
    ),
    description: THREE_LINES,
  },
  render: (args) => (
    <Column width={375}>
      <ListRows>
        <ListRow {...args} />
      </ListRows>
    </Column>
  ),
  play: async ({ canvas, canvasElement }) => {
    await picturesLoaded(canvasElement)
    const row = rowOf(canvasElement)
    await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth)
    const multi = canvas.getByRole('button', { name: '+ Multi' }).getBoundingClientRect()
    const joinedButton = canvas.getByRole('button', { name: 'Joined' }).getBoundingClientRect()
    await expect(Math.round(joinedButton.left - multi.right)).toBe(8)
    await expect(Math.round(row.getBoundingClientRect().right - joinedButton.right)).toBe(16)
    await expect(boxOf(canvas.getByRole('link')).height).toBeGreaterThanOrEqual(44)
    await expectApprovedLook(canvasElement, 'list-row-two-actions', { forcedStates: false })
  },
})

/** Several rows share one list with no dividers and no hover fill. */
export const InAList = meta.story({
  name: 'In a list',
  render: () => (
    <Column>
      <ListRows>
        <ListRow
          actions={joined}
          description={ONE_LINE}
          href="/r/fernclub"
          name="r/fernclub"
          src={sampleAvatar(1)}
        />
        <ListRow
          actions={joined}
          description={THREE_LINES}
          href="/r/windowsill"
          name="r/windowsill"
          src={sampleAvatar(2)}
        />
        <ListRow actions={joined} href="/r/cuttings" name="r/cuttings" src={sampleAvatar(3)} />
      </ListRows>
    </Column>
  ),
  play: async ({ canvasElement }) => {
    await picturesLoaded(canvasElement)
    const list = canvasElement.querySelector('ul')!
    await expect(list.children).toHaveLength(3)
    await expect(getComputedStyle(list).listStyleType).toBe('none')
    await expect(getComputedStyle(list).paddingLeft).toBe('0px')
    await expectHeight(boxOf(list).height, 56 + 84 + 56)
    await expectApprovedLook(canvasElement, 'list-row-in-a-list', { forcedStates: false })
  },
})

/** The loading placeholder: rows with the same heights as the real ones. */
export const Skeleton = meta.story({
  render: () => (
    <Column>
      <ListRowSkeleton />
    </Column>
  ),
  play: async ({ canvasElement }) => {
    const rows = canvasElement.querySelectorAll('li')
    await expect(rows).toHaveLength(6)
    for (const row of rows) await expect(boxOf(row).height).toBe(56)
    await expect(canvasElement.querySelector('[aria-busy="true"]')).not.toBeNull()
    await expectApprovedLook(canvasElement, 'list-row-skeleton', { forcedStates: false })
  },
})

/**
 * A community with no picture shows the r/ icon search results use, 40px like a picture. A
 * person with no picture keeps the person icon.
 *
 * @summary rows with no picture: a community and a person
 */
export const NoPicture = meta.story({
  name: 'No picture',
  render: () => (
    <Column>
      <ListRows>
        <ListRow community href="/r/fernclub" name="r/fernclub" />
        <ListRow href="/user/fernfan" name="u/fernfan" />
      </ListRows>
    </Column>
  ),
  play: async ({ canvasElement }) => {
    const [community, person] = canvasElement.querySelectorAll('li svg')
    await expect(boxOf(community!)).toEqual({ width: 40, height: 40 })
    await expect(boxOf(person!)).toEqual({ width: 26, height: 26 })
  },
})

/**
 * A community's own title, between the name and the details. A very long one stops at two lines
 * in a 320px box.
 *
 * @summary rows with a community's own title, short and very long
 */
export const WithTagline = meta.story({
  name: 'Taglines',
  args: { details: '35.2K members', tagline: 'Ferns and other shade plants' },
  render: (args) => (
    <>
      <Column>
        <ListRows>
          <ListRow {...args} />
        </ListRows>
      </Column>
      <Column width={320}>
        <ListRows>
          <ListRow {...args} details={undefined} tagline={`Ferns ${'unbroken'.repeat(30)}`} />
        </ListRows>
      </Column>
    </>
  ),
  play: async ({ canvas, canvasElement }) => {
    const tagline = canvas.getByText('Ferns and other shade plants')
    await expect(tagline).toBeVisible()
    await expect(getComputedStyle(tagline).color).toBe(byTheme(TEXT_2[0], TEXT_2[1]))

    const long = canvasElement.querySelectorAll('li')[1]!
    await expect(long.scrollWidth).toBeLessThanOrEqual(long.clientWidth)
    await expect(boxOf(canvas.getByText(/^Ferns unbroken/)).height).toBeLessThanOrEqual(32)
  },
})

/**
 * With the browser's text size at 32px the buttons drop under the text, and the name stays whole.
 *
 * @summary a row with two actions at twice the text size
 */
export const LargeText = meta.story({
  name: 'Large text',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: TwoActionsOnPhone.input.args,
  render: (args) => (
    <Column width={375}>
      <ListRows>
        <ListRow {...args} name="r/learnprogramming" />
      </ListRows>
    </Column>
  ),
  play: async ({ canvas, canvasElement }) => {
    const root = canvasElement.ownerDocument.documentElement
    root.style.fontSize = '32px'
    try {
      const row = rowOf(canvasElement)
      const name = canvas.getByText('r/learnprogramming')
      await expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth)
      await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth)
      const multi = canvas.getByRole('button', { name: '+ Multi' }).getBoundingClientRect()
      const link = canvas.getByRole('link').getBoundingClientRect()
      await expect(multi.top).toBeGreaterThanOrEqual(link.bottom)
    } finally {
      root.style.fontSize = ''
    }
  },
})
