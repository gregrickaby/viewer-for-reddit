import preview from '@/.storybook/preview'
import { expectScreen } from '@/components/design/story/screen-checks'
import { AboutScreen } from '@/components/site/about-screen'

const meta = preview.meta({
  title: 'Pages/About',
  component: AboutScreen,
  parameters: { layout: 'fullscreen' },
})

/** @summary the About page */
export const Default = meta.story({
  play: async ({ canvasElement }) => {
    await expectScreen(canvasElement, { framed: true })
  },
})
