import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { SettingsSection } from '@/components/design/settings/settings-section'
import { SettingsSkeleton } from '@/components/design/settings/settings-skeleton'
import { ThemeChoice } from '@/components/design/settings/theme-choice'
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
 * The page's two sections: a switch row, then three radio rows, with one busy label.
 *
 * @summary the loading placeholder for the Settings page
 */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const root = canvasElement.querySelector<HTMLElement>('[aria-busy="true"]')!
    await expect(root).toBeVisible()
    await expect(canvas.getByText('Loading settings…')).toBeInTheDocument()
    const rows = canvasElement.querySelectorAll<HTMLElement>('[class*="row"]')
    await expect([...rows].map((row) => boxOf(row).height)).toEqual([52, 44, 44, 44])
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
    await expectSteadyLook(canvasElement, 'settings-skeleton-default')
  },
})

/**
 * The placeholder is as high as the Settings page's two sections.
 *
 * @summary the placeholder's height next to the real sections
 */
export const MatchesRealSection = meta.story({
  name: 'Matches a real section',
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <div style={{ inlineSize: 360 }}>
      <SettingsSkeleton />
      <div data-real="">
        <SettingsSection title="Content">
          <form action="/settings" method="post">
            <Switch
              description="Hides adult images and videos until you choose to show them. Spoilers are always hidden."
              label="Blur NSFW media"
              name="blur"
              on={false}
              value="on"
            />
          </form>
        </SettingsSection>
        <SettingsSection title="Experience">
          <ThemeChoice name="theme" value="system" />
        </SettingsSection>
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const skeleton = canvasElement.querySelector<HTMLElement>('[aria-busy="true"]')!
    const real = canvasElement.querySelector<HTMLElement>('[data-real]')!
    await expect(Math.abs(boxOf(skeleton).height - boxOf(real).height)).toBeLessThanOrEqual(1)
  },
})
