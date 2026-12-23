import type { ReactNode } from 'react'
import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { openMenu } from '@/components/design/story/menu-play'
import { expectReportPanel, partsOf } from '@/components/design/story/report-play'
import { MANY_RULES, SITE_RULES } from '@/components/design/story/report-samples'
import { ReportStage } from '@/components/design/story/report-stage'
import { ReportPanel, type ReportPanelFormProps } from '@/components/design/ui/report-panel'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Molecules/Report panel',
  component: ReportPanel as (props: ReportPanelFormProps) => ReactNode,
  parameters: { layout: 'fullscreen' },
  args: {
    id: 'report-story',
    siteRules: SITE_RULES,
  },
  render: (args) => (
    <ReportStage id={args.id}>
      <ReportPanel {...args} />
    </ReportStage>
  ),
  // Its props are a union, which react-docgen can't read, so the docs table takes its rows here.
  argTypes: {
    id: {
      description: "The panel's id, which the trigger points at, such as `report-abc123`.",
      table: { type: { summary: 'string' } },
    },
    state: {
      description:
        'The form as it opens, the work running, the thank-you line, the form with a message, or a prompt to sign in again.',
      table: { type: { summary: "'choosing' | 'sending' | 'sent' | 'failed' | 'sign-in'" } },
    },
    siteRules: {
      description: "Reddit's own rules. Required except with `sign-in`.",
      table: { type: { summary: 'ReportReason[]' } },
    },
    chosen: {
      description: 'The value of the reason picked so far. It stays picked after a failure.',
      table: { type: { summary: 'string' } },
    },
    fields: {
      description: "Hidden inputs for the form, such as the post's name.",
      table: { type: { summary: 'ReactNode' } },
    },
    error: {
      description: 'Says why sending failed, in a line over the buttons.',
      table: { type: { summary: 'string' } },
    },
    signInHref: {
      description: 'With `sign-in`: the sign-in address, kept as given.',
      table: { type: { summary: 'string' } },
    },
  },
  tags: ['webkit'],
})

/**
 * The panel as it opens after Report is pressed in the Options menu. Under 768px it is a sheet on
 * the bottom edge over a dimmed page, titled Report post, with the same round close button and
 * line as the Options sheet. From 768px it is a 480px panel in the middle of the screen over the
 * dimmed page. One required group of native radios asks why, with Reddit's rules, then Cancel and
 * Report. Nothing is picked: sending now would stop at the
 * browser's own "select one of these options" message.
 *
 * @summary choosing one of Reddit's rules
 */
export const Choosing = meta.story({
  name: 'Choosing',
  play: async ({ canvasElement }) => {
    const { radios } = await expectReportPanel(canvasElement)
    await expect(radios.some((radio) => radio.checked)).toBe(false)
  },
})

/**
 * Report was pressed. The radios and Report fade and take no more presses, the choice stays, and
 * Report stays in the tab order, so focus is not lost. Cancel still closes the panel.
 *
 * @summary sending: the form dims and the choice stays
 */
export const Sending = meta.story({
  name: 'Sending',
  args: { chosen: 'site:Harassment', state: 'sending' },
  play: async ({ canvas, canvasElement }) => {
    await expectReportPanel(canvasElement)
    await expect(canvas.getByRole('radio', { name: 'Harassment' })).toBeChecked()
  },
})

/**
 * Reddit took the report. The form is replaced by one line, read out to screen readers, saying it
 * was sent and that the post is now hidden (Reddit hides a post when it is reported), and a Done
 * button.
 *
 * @summary sent: thanks, and the post is hidden
 */
export const Sent = meta.story({
  name: 'Sent',
  args: { state: 'sent' },
  play: async ({ canvas, canvasElement }) => {
    await expectReportPanel(canvasElement)
    await expect(canvas.getByRole('button', { name: 'Done' })).toBeVisible()
  },
})

/**
 * Sending failed. The form is back with the choice kept, a line over the buttons says what
 * happened (read out as an alert), and Report works again.
 *
 * @summary failed: the choice stays and Report tries again
 */
export const Failed = meta.story({
  name: 'Failed',
  args: { chosen: 'site:Spam', error: "Couldn't send your report. Try again.", state: 'failed' },
  play: async ({ canvasElement }) => {
    await expectReportPanel(canvasElement)
  },
})

/**
 * The reader signed in before Report needed a permission. The form gives way to a short
 * explanation and a Sign in again link to the address the caller gives.
 *
 * @summary sign in again: no permission to report yet
 */
export const SignInAgain = meta.story({
  name: 'Sign in again',
  tags: HIDDEN,
  render: (args) => (
    <ReportStage id={args.id}>
      <ReportPanel
        id={args.id}
        signInHref="/api/auth/login?returnTo=%2Fr%2FPugLife"
        state="sign-in"
      />
    </ReportStage>
  ),
  play: async ({ canvasElement }) => {
    await expectReportPanel(canvasElement)
  },
})

/**
 * Sixteen rules, one of them long. The long name wraps inside its
 * row. The reasons scroll inside the panel, under the title and above the buttons, which stay in
 * reach. The page behind doesn't scroll (`app/styles/base.css`); a drag on the rows was checked on
 * an iOS simulator.
 *
 * @summary many rules: the list scrolls and the buttons stay
 */
export const ManyRules = meta.story({
  name: 'Many rules',
  tags: HIDDEN,
  args: { siteRules: MANY_RULES },
  play: async ({ canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    const { scroll, footer, sheet } = partsOf(panel)
    await expect(scroll!.scrollHeight).toBeGreaterThan(scroll!.clientHeight)
    await expect(getComputedStyle(scroll!).overflowY).toBe('auto')
    await expect(getComputedStyle(sheet).overflowY).toBe('hidden')
    await expect(footer!.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight)
    await expect(footer!.getBoundingClientRect().bottom).toBeGreaterThanOrEqual(
      sheet.getBoundingClientRect().bottom - 1,
    )
  },
})
