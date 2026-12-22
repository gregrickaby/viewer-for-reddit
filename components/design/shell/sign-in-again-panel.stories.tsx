import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { SignInAgainPanel } from '@/components/design/shell/sign-in-again-panel'
import { expectReportPanel } from '@/components/design/story/report-play'
import { ReportStage } from '@/components/design/story/report-stage'

const meta = preview.meta({
  title: 'Molecules/Sign in again panel',
  component: SignInAgainPanel,
  parameters: { layout: 'fullscreen' },
  render: (args) => (
    <ReportStage id={args.id}>
      <SignInAgainPanel {...args} />
    </ReportStage>
  ),
})

/**
 * What Hide shows a reader who signed in before Hide needed a permission: the panel titled Hide
 * post, one explanation, Cancel and a Sign in again link. Report's own sign-in state is the same
 * body under the Report post title.
 *
 * @summary the panel Hide opens for a reader who must sign in again
 */
export const Hide = meta.story({
  name: 'Default',
  args: {
    action: 'hide',
    id: 'sign-in-story',
    signInHref: '/api/auth/login?returnTo=%2Fr%2FPugLife',
  },
  play: async ({ canvas, canvasElement }) => {
    await expectReportPanel(canvasElement)
    await expect(canvas.getByText(/To hide posts, sign in again/)).toBeVisible()
    await expect(canvas.getByRole('link', { name: 'Sign in again' })).toHaveAttribute(
      'href',
      '/api/auth/login?returnTo=%2Fr%2FPugLife',
    )
    await expect(canvas.getByRole('button', { name: 'Cancel' })).toBeVisible()
  },
})
