import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { currentTheme, isCoarsePointer } from '@/components/design/story/play'

const meta = preview.meta({
  title: 'Tests/Environment',
  // Runs in every browser and theme of the test run; the sidebar and docs don't list it.
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => <p>Test environment</p>,
})

/** Checks that each run is in the theme and on the kind of screen it says it is. */
export const Environment = meta.story({
  play: async () => {
    const theme = currentTheme()
    // The test project pins the theme; the page must have rendered it.
    if (import.meta.env.SB_THEME) await expect(theme).toBe(import.meta.env.SB_THEME)
    await expect(getComputedStyle(document.documentElement).colorScheme).toBe(theme)
    const page = getComputedStyle(document.body).backgroundColor
    await expect(page).toBe(theme === 'dark' ? 'rgb(14, 17, 19)' : 'rgb(255, 255, 255)')

    // The phone run is 390px wide with touch; every other run has a mouse.
    const phone = window.innerWidth <= 430
    await expect(isCoarsePointer()).toBe(phone)
    await expect(matchMedia('(hover: hover)').matches).toBe(!phone)
  },
})
