import { useState } from 'react'
import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { AddToFeedMenu } from '@/components/design/feed/add-to-feed-menu'
import { menuIn, openMenu, sheetOf } from '@/components/design/story/menu-play'
import { MenuStage } from '@/components/design/story/menu-stage'
import { boxOf, expectApprovedLook, expectTapArea } from '@/components/design/story/play'
import { Button } from '@/components/design/ui/button'
import { Checkbox } from '@/components/design/ui/checkbox'

interface Row {
  name: string
  on: boolean
  state?: 'failed' | 'saving'
}

/** One row per custom feed. A press flips the tick, as the page's action will. */
function Rows({ rows }: { rows: Row[] }) {
  const [ticks, setTicks] = useState(() => rows.map((row) => row.on))
  return (
    <>
      {rows.map((row, index) => (
        <li key={row.name}>
          <Checkbox
            aria-busy={row.state === 'saving' || undefined}
            checked={ticks[index]!}
            disabled={row.state === 'saving'}
            error={row.state === 'failed' ? "Couldn't save. Try again." : undefined}
            label={row.name}
            onClick={() => setTicks((all) => all.map((tick, at) => (at === index ? !tick : tick)))}
          />
        </li>
      ))}
    </>
  )
}

const FEEDS: Row[] = [
  { name: 'Cute dogs', on: true },
  { name: 'Cooking', on: false },
  { name: 'News', on: true },
]

const meta = preview.meta({
  title: 'Molecules/Add to feed menu',
  component: AddToFeedMenu,
  parameters: { layout: 'fullscreen' },
  args: {
    label: 'r/PugLife',
    manageHref: '/multis',
    action: '/multis',
    // Nothing is posted from a story.
    onSubmit: (event) => event.preventDefault(),
    children: <Rows rows={FEEDS} />,
  },
  render: (args) => (
    <MenuStage>
      <AddToFeedMenu {...args} />
    </MenuStage>
  ),
})

/** The open panel: named, on screen, with the rows and the manage link. */
async function expectMenu(canvasElement: HTMLElement, label: string) {
  const { panel, trigger } = await openMenu(canvasElement)
  const sheet = sheetOf(panel)
  const rect = sheet.getBoundingClientRect()
  await expect(panel).toBeVisible()
  await expect(panel).toHaveAccessibleName(`Add ${label} to`)
  // "+ Multi" leads the name, so it holds the button's visible text.
  await expect(trigger.getAttribute('aria-label')).toMatch(
    new RegExp(`Add ${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} to a custom feed$`),
  )
  await expect(rect.left).toBeGreaterThanOrEqual(0)
  await expect(rect.top).toBeGreaterThanOrEqual(0)
  await expect(rect.right).toBeLessThanOrEqual(window.innerWidth)
  await expect(rect.bottom).toBeLessThanOrEqual(window.innerHeight)
  await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
    document.documentElement.clientWidth,
  )
  const manage = panel.querySelector<HTMLAnchorElement>('a')!
  await expect(manage).toHaveTextContent('Manage custom feeds')
  await expect(manage.getAttribute('href')).toBe('/multis')
  await expect(boxOf(manage).height).toBeGreaterThanOrEqual(44)
  await expectTapArea(manage)
  return { panel, sheet, trigger }
}

/**
 * Some custom feeds already hold the community. The button reads "+ Multi"; the panel is titled
 * "Add r/PugLife to" and lists one tick row per custom feed, with Manage custom feeds under
 * them. The rows share one form, a tick saves its own row, and the panel stays open. It opens
 * with no script.
 *
 * @summary some feeds ticked
 */
export const SomeTicked = meta.story({
  name: 'Some ticked',
  play: async ({ canvas, canvasElement }) => {
    const { sheet } = await expectMenu(canvasElement, 'r/PugLife')
    const boxes = canvas.getAllByRole('checkbox')
    await expect(boxes.map((box) => box.getAttribute('aria-checked'))).toEqual([
      'true',
      'false',
      'true',
    ])
    for (const box of boxes) await expect(box.closest('form')).toBe(boxes[0]!.closest('form'))
    await expect(boxes[0]!.closest('form')).not.toBeNull()
    // The rows tile edge to edge, so each is a 44px target of its own.
    for (const box of boxes) await expect(boxOf(box).height).toBeGreaterThanOrEqual(44)
    await expectApprovedLook(canvasElement, 'add-to-feed-menu-some', {
      forcedStates: false,
      element: sheet,
    })
  },
})

/** Pressing a row saves it and leaves the panel open, so several feeds can be ticked in one visit. */
export const StaysOpen = SomeTicked.extend({
  name: 'Stays open after a tick',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await expectMenu(canvasElement, 'r/PugLife')
    const cooking = canvas.getByRole('checkbox', { name: 'Cooking' })
    cooking.click()
    await waitFor(() => expect(cooking).toHaveAttribute('aria-checked', 'true'))
    await expect(panel.matches(':popover-open')).toBe(true)
  },
})

/**
 * The community is in none of the custom feeds yet.
 *
 * @summary none ticked
 */
export const NoneTicked = meta.story({
  name: 'None ticked',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: {
    children: (
      <Rows
        rows={[
          { name: 'Cute dogs', on: false },
          { name: 'Cooking', on: false },
        ]}
      />
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    await expectMenu(canvasElement, 'r/PugLife')
    for (const box of canvas.getAllByRole('checkbox')) {
      await expect(box).toHaveAttribute('aria-checked', 'false')
    }
  },
})

/**
 * The reader has no custom feeds: one line says so, and the manage link stays.
 *
 * @summary no custom feeds
 */
export const NoFeeds = meta.story({
  name: 'No custom feeds',
  args: { children: null, empty: true },
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await expectMenu(canvasElement, 'r/PugLife')
    await expect(canvas.getByText("You don't have any custom feeds yet.")).toBeVisible()
    await expect(canvas.queryByRole('checkbox')).toBeNull()
    await expect(panel.querySelector('ul')).toBeNull()
  },
})

const MANY: Row[] = Array.from({ length: 30 }, (_, index) => ({
  name: `Custom feed number ${index + 1}`,
  on: index % 3 === 0,
}))

/**
 * Thirty custom feeds: the rows scroll inside the panel while the title and the manage link stay
 * in reach, and the panel never grows past the screen.
 *
 * @summary a long list scrolls inside the panel
 */
export const LongList = meta.story({
  name: 'Long list',
  args: { children: <Rows rows={MANY} /> },
  play: async ({ canvasElement }) => {
    const { panel, sheet } = await expectMenu(canvasElement, 'r/PugLife')
    const list = panel.querySelector('ul')!
    await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight)
    await expect(getComputedStyle(list).overflowY).toBe('auto')
    await expect(sheet.getBoundingClientRect().height).toBeLessThanOrEqual(window.innerHeight)
  },
})

/**
 * A feed name with no spaces wrap inside the panel and never widen it.
 *
 * @summary a long name wraps
 */
export const LongName = meta.story({
  name: 'Long name',
  args: {
    children: (
      <Rows
        rows={[
          {
            name: 'my_favourite_pictures_of_very_good_dogs_and_their_owners_from_everywhere',
            on: true,
          },
          { name: 'Cooking', on: false },
        ]}
      />
    ),
  },
  play: async ({ canvasElement }) => {
    const { panel, sheet } = await expectMenu(canvasElement, 'r/PugLife')
    await expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth)
    await expect(sheet.scrollWidth).toBeLessThanOrEqual(sheet.clientWidth)
  },
})

/**
 * A row is saving: its box takes no press and reads as busy, and the other rows work.
 *
 * @summary a row saving
 */
export const Saving = meta.story({
  name: 'Saving',
  args: {
    children: (
      <Rows
        rows={[
          { name: 'Cute dogs', on: false, state: 'saving' },
          { name: 'Cooking', on: false },
        ]}
      />
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    await expectMenu(canvasElement, 'r/PugLife')
    const saving = canvas.getByRole('checkbox', { name: 'Cute dogs' })
    await expect(saving).toBeDisabled()
    await expect(saving).toHaveAttribute('aria-busy', 'true')
    await expect(canvas.getByRole('checkbox', { name: 'Cooking' })).toBeEnabled()
  },
})

/**
 * A row failed to save: the box stays as it was and a red line under it says so, read after the
 * name.
 *
 * @summary a row that failed
 */
export const Failed = meta.story({
  name: 'Failed',
  args: {
    children: (
      <Rows
        rows={[
          { name: 'Cute dogs', on: false, state: 'failed' },
          { name: 'Cooking', on: true },
        ]}
      />
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    await expectMenu(canvasElement, 'r/PugLife')
    const failed = canvas.getByRole('checkbox', { name: 'Cute dogs' })
    await expect(failed).toHaveAccessibleDescription("Couldn't save. Try again.")
    await expect(failed).toHaveAttribute('aria-invalid', 'true')
  },
})

/**
 * The same menu with the label "+ Custom feed", to compare with "+ Multi".
 *
 * @summary the "+ Custom feed" label
 */
export const CustomFeedLabel = meta.story({
  name: 'Custom feed label',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { triggerLabel: '+ Custom feed' },
  play: async ({ canvasElement }) => {
    const { trigger } = menuIn(canvasElement)
    await expect(trigger).toHaveTextContent('+ Custom feed')
    await expect(trigger).toHaveAccessibleName('Add r/PugLife to a custom feed')
    await expectMenu(canvasElement, 'r/PugLife')
  },
})

/**
 * The 32px button beside Join in a list row. On a phone its tap area is still 44px tall.
 *
 * @summary the small button beside Joined
 */
export const SmallInARow = meta.story({
  name: 'Small in a row',
  args: { size: 'sm' },
  render: (args) => (
    <MenuStage edge="start">
      <div style={{ display: 'flex', gap: 8 }}>
        <Button size="sm" variant="outlined">
          Joined
        </Button>
        <AddToFeedMenu {...args} />
      </div>
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { trigger } = menuIn(canvasElement)
    await expect(boxOf(trigger).height).toBe(32)
    await expectTapArea(trigger)
    await expectMenu(canvasElement, 'r/PugLife')
  },
})
