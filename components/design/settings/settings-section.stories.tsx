import { useState } from 'react'
import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { SettingsSection } from '@/components/design/settings/settings-section'
import { ThemeChoice } from '@/components/design/settings/theme-choice'
import {
  boxOf,
  byTheme,
  expectSameLeftEdge,
  expectSteadyLook,
  expectTapArea,
} from '@/components/design/story/play'
import { Button } from '@/components/design/ui/button'
import { Switch } from '@/components/design/ui/switch'

const meta = preview.meta({
  title: 'Molecules/Settings section',
  component: SettingsSection,
  args: { title: 'Experience', children: null },
  parameters: { layout: 'padded' },
  decorators: [
    (Story) => (
      <div style={{ inlineSize: 'min(100%, 640px)' }}>
        <Story />
      </div>
    ),
  ],
})

function BlurRow({ description }: { description?: string }) {
  const [on, setOn] = useState(true)
  return (
    <form
      action="/settings"
      method="post"
      onSubmit={(event) => {
        event.preventDefault()
        setOn((current) => !current)
      }}
    >
      <Switch
        description={description}
        label="Blur NSFW media"
        name="blur"
        on={on}
        value="toggle"
      />
    </form>
  )
}

/**
 * A section: the title as an `h2` (600 18/24) over its rows, on the page with no card and no
 * divider. A switch row is 48px high and its switch sits at the end.
 *
 * @summary a settings section with the display mode group and the blur switch
 */
export const Default = meta.story({
  render: (args) => (
    <SettingsSection {...args}>
      <ThemeChoice name="theme" value="system" />
      <BlurRow />
    </SettingsSection>
  ),
  play: async ({ canvas, canvasElement }) => {
    const heading = canvas.getByRole('heading', { level: 2, name: 'Experience' })
    const style = getComputedStyle(heading)
    await expect(style.fontWeight).toBe('600')
    await expect(style.fontSize).toBe('18px')
    await expect(style.lineHeight).toBe('24px')
    await expect(style.color).toBe(byTheme('rgb(51, 61, 66)', 'rgb(183, 202, 212)'))
    await expect(canvas.getByRole('region', { name: 'Experience' })).toBeInTheDocument()
    await expect(canvas.getAllByRole('radio')).toHaveLength(3)
    const row = canvas.getByRole('switch', { name: 'Blur NSFW media' })
    await expect(boxOf(row).height).toBe(48)
    await expect(getComputedStyle(row).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expect(getComputedStyle(row).borderTopWidth).toBe('0px')
    await expect(Math.round(boxOf(row).width)).toBe(Math.round(boxOf(heading).width))
    const track = row.querySelector<HTMLElement>('[aria-hidden="true"]')!
    await expect(boxOf(track)).toEqual({ width: 48, height: 32 })
    await expectTapArea(row)
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
    await expectSameLeftEdge([
      heading,
      canvas.getByText('Display mode'),
      ...canvas.getAllByRole('radio'),
      row.querySelector<HTMLElement>('[id]')!,
    ])
    await expectSteadyLook(canvasElement, 'settings-section-default')
  },
})

/**
 * The theme group with Save, which the page shows only without script.
 *
 * @summary a section whose display mode group has a Save button
 */
export const WithSave = meta.story({
  name: 'With Save',
  render: (args) => (
    <SettingsSection {...args}>
      <ThemeChoice name="theme" saveSlot={<Button type="submit">Save</Button>} value="dark" />
      <BlurRow />
    </SettingsSection>
  ),
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('radio', { name: 'Dark' })).toBeChecked()
    await expect(canvas.getByRole('button', { name: 'Save' })).toBeVisible()
    await expectSteadyLook(canvasElement, 'settings-section-with-save')
  },
})

/**
 * A switch row with a description, at 360px wide: the description wraps under the label and
 * nothing runs past the edge.
 *
 * @summary a long description wrapping at 360px
 */
export const LongDescription = meta.story({
  name: 'Long description',
  decorators: [
    (Story) => (
      <div style={{ inlineSize: 360 }}>
        <Story />
      </div>
    ),
  ],
  render: (args) => (
    <SettingsSection {...args}>
      <BlurRow description="Blur images and videos in communities marked as not safe for work until you tap to view them, on every page and in every feed" />
    </SettingsSection>
  ),
  play: async ({ canvas, canvasElement }) => {
    const row = canvas.getByRole('switch', { name: 'Blur NSFW media' })
    await expect(boxOf(row).height).toBeGreaterThan(48)
    await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth)
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
    await expect(row).toHaveAccessibleDescription(/Blur images and videos/)
  },
})
