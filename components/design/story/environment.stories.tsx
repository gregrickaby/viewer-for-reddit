import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { isCoarsePointer } from '@/components/design/story/play'

const meta = preview.meta({
  title: 'Tests/Environment',
  // Runs in both test projects; the sidebar and docs don't list it.
  tags: ['!dev', '!autodocs', '!manifest', 'webkit'],
  render: () => <p>Test environment</p>,
})

/** Checks that each run is in the light theme and on the kind of screen it says it is. */
export const Environment = meta.story({
  play: async () => {
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('light'))
    await expect(getComputedStyle(document.documentElement).colorScheme).toBe('light')
    await expect(getComputedStyle(document.body).backgroundColor).toBe('rgb(255, 255, 255)')

    // The WebKit run is 390px wide with touch; the Chromium run has a mouse.
    const phone = window.innerWidth <= 430
    await expect(isCoarsePointer()).toBe(phone)
    await expect(matchMedia('(hover: hover)').matches).toBe(!phone)
  },
})
