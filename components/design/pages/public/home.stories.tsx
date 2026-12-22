import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { expectScreen } from '@/components/design/story/screen-checks'
import { LandingScreen } from '@/components/site/landing-screen'
import { LandingPreview, SignInPanel } from '@/components/site/landing-sign-in'

const meta = preview.meta({
  title: 'Pages/Home, signed out',
  component: LandingScreen,
  args: { preview: <LandingPreview />, signIn: <SignInPanel /> },
  parameters: { layout: 'fullscreen' },
})

/** @summary the home page before signing in */
export const Default = meta.story({
  play: async ({ canvasElement }) => {
    await expectScreen(canvasElement, { framed: true })
  },
})

/** @summary after a session ends */
export const SessionEnded = meta.story({
  name: 'Session ended',
  args: { signIn: <SignInPanel error="session_expired" /> },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('alert')).toHaveTextContent('Your session ended.')
    await expectScreen(canvasElement, { framed: true })
  },
})

/** @summary signed out, when Reddit didn't confirm the access was removed */
export const SignedOutUnconfirmed = meta.story({
  name: 'Sign-out notice',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { signIn: <SignInPanel error="revoke_failed" /> },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('alert')).toHaveTextContent('Reddit app settings')
    await expectScreen(canvasElement, { framed: true })
  },
})
