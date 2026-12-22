import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { expectScreen } from '@/components/design/story/screen-checks'
import { NothingHere } from '@/components/errors/nothing-here'

const meta = preview.meta({ title: 'Pages/Not found, signed in', component: NothingHere })

/** @summary a community, user or post Reddit doesn't have */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('heading', { level: 1, name: 'Nothing here' })).toBeVisible()
    await expectScreen(canvasElement)
  },
})
