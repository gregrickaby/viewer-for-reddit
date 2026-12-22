import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { SettingsSection } from '@/components/design/settings/settings-section'
import { SettingsSkeleton } from '@/components/design/settings/settings-skeleton'
import { boxOf, expectSteadyLook } from '@/components/design/story/play'
import { Switch } from '@/components/design/ui/switch'

const meta = preview.meta({
  title: 'Molecules/Settings skeleton',
  component: SettingsSkeleton,
  parameters: { layout: 'padded' },
  render: () => (
    <div style={{ inlineSize: 'min(100%, 640px)' }}>
      <SettingsSkeleton />
    </div>
  ),
})

/**
 * One heading shape and three 48px row shapes, with one busy label for assistive technology.
 *
 * @summary the loading placeholder for the Settings page
 */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const root = canvasElement.querySelector<HTMLElement>('[aria-busy="true"]')!
    await expect(root).toBeVisible()
    await expect(canvas.getByText('Loading settings…')).toBeInTheDocument()
    const rows = canvasElement.querySelectorAll<HTMLElement>('[class*="row"]')
    await expect(rows).toHaveLength(3)
    for (const row of rows) await expect(boxOf(row).height).toBe(48)
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
    await expectSteadyLook(canvasElement, 'settings-skeleton-default')
  },
})

/**
 * The placeholder is as high as a real section with a heading and three switch rows.
 *
 * @summary the placeholder's height next to the real section
 */
export const MatchesRealSection = meta.story({
  name: 'Matches a real section',
  render: () => (
    <div style={{ inlineSize: 360 }}>
      <SettingsSkeleton />
      <SettingsSection title="Experience">
        {['One', 'Two', 'Three'].map((label) => (
          <form action="/settings" key={label} method="post">
            <Switch label={label} name={label} on={false} value="toggle" />
          </form>
        ))}
      </SettingsSection>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const skeleton = canvasElement.querySelector<HTMLElement>('[aria-busy="true"]')!
    const real = canvasElement.querySelector<HTMLElement>('section')!
    await expect(Math.abs(boxOf(skeleton).height - boxOf(real).height)).toBeLessThanOrEqual(1)
  },
})
