import preview from '@/.storybook/preview'
import { expectScreen } from '@/components/design/story/screen-checks'
import { DonateScreen } from '@/components/site/donate-screen'

const meta = preview.meta({
  title: 'Pages/Donate',
  component: DonateScreen,
  parameters: { layout: 'fullscreen' },
})

/** @summary the Donate page */
export const Default = meta.story({
  play: async ({ canvasElement }) => {
    await expectScreen(canvasElement, { framed: true })
  },
})
