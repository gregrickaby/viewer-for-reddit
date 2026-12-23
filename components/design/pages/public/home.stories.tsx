import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { atLargeText, expectFitsPhone, expectScreen } from '@/components/design/story/screen-checks'
import { LandingScreen } from '@/components/site/landing-screen'
import { LandingPreview, SignInError, SignInForm } from '@/components/site/landing-sign-in'

const meta = preview.meta({
  title: 'Pages/Home, signed out',
  component: LandingScreen,
  args: {
    closingSignIn: <SignInForm />,
    preview: <LandingPreview />,
    signIn: <SignInForm />,
  },
  parameters: { layout: 'fullscreen' },
})

/** @summary the home page before signing in */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const [signIn] = canvas.getAllByRole('button', { name: 'Sign in with Reddit' })
    await expect(getComputedStyle(signIn!).backgroundColor).toBe('rgb(203, 52, 0)')
    await expect(getComputedStyle(signIn!).fontFamily).toMatch(/reddit.?sans/i)
    // Beside the words from 56rem, under them on anything narrower.
    const title = canvas.getByRole('heading', { level: 1 }).getBoundingClientRect()
    const picture = canvas
      .getByRole('link', { name: 'Sign in with Reddit' })
      .getBoundingClientRect()
    await expect(picture.left).toBeGreaterThan(title.right)
    await expectScreen(canvasElement, { framed: true })
  },
})

/** @summary after a session ends */
export const SessionEnded = meta.story({
  name: 'Session ended',
  args: {
    signIn: (
      <>
        <SignInError error="session_expired" />
        <SignInForm />
      </>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('alert')).toHaveTextContent('Your session ended.')
    await expectScreen(canvasElement, { framed: true })
  },
})

/** @summary signed out, when Reddit didn't confirm the access was removed */
export const SignedOutUnconfirmed = meta.story({
  name: 'Sign-out notice',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: {
    signIn: (
      <>
        <SignInError error="revoke_failed" />
        <SignInForm />
      </>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('alert')).toHaveTextContent('Reddit app settings')
    await expectScreen(canvasElement, { framed: true })
  },
})

/** @summary the home page on a phone with text at 200% */
export const LargeText = meta.story({
  name: 'Large text',
  tags: ['!dev', '!autodocs', '!manifest', 'webkit'],
  beforeEach: atLargeText,
  play: async ({ canvasElement }) => {
    // Pages lay out by the window's width, so only a phone-sized one can show this.
    if (matchMedia('(width < 32rem)').matches) await expectFitsPhone(canvasElement)
  },
})
