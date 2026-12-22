import type { ReactNode } from 'react'
import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { openMenu } from '@/components/design/story/menu-play'
import { MenuStage } from '@/components/design/story/menu-stage'
import { expectApprovedLook } from '@/components/design/story/play'
import { expectReportPanel, partsOf } from '@/components/design/story/report-play'
import { COMMUNITY_RULES, MANY_RULES, SITE_RULES } from '@/components/design/story/report-samples'
import { ReportStage } from '@/components/design/story/report-stage'
import { Action } from '@/components/design/ui/action'
import { ReportPanel, type ReportPanelFormProps } from '@/components/design/ui/report-panel'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Molecules/Report panel',
  component: ReportPanel as (props: ReportPanelFormProps) => ReactNode,
  parameters: { layout: 'fullscreen' },
  args: {
    action: '/report',
    communityName: 'r/PugLife',
    communityRules: COMMUNITY_RULES,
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
    subject: {
      description: 'What is being reported, which picks the wording. It defaults to `post`.',
      table: { type: { summary: "'post' | 'comment'" } },
    },
    state: {
      description:
        'The form as it opens, the work running, the thank-you line, the form with a message, or a prompt to sign in again.',
      table: { type: { summary: "'choosing' | 'sending' | 'sent' | 'failed' | 'sign-in'" } },
    },
    communityName: {
      description:
        "The community's name with its prefix, such as `r/PugLife`, for the heading of its rules.",
      table: { type: { summary: 'string' } },
    },
    communityRules: {
      description:
        "The community's rules, offered first. Leave it empty for a community with none.",
      table: { type: { summary: 'ReportReason[]' } },
    },
    siteRules: {
      description:
        "Reddit's own rules, offered after the community's. Required except with `sign-in`.",
      table: { type: { summary: 'ReportReason[]' } },
    },
    chosen: {
      description: 'The value of the reason picked so far. It stays picked after a failure.',
      table: { type: { summary: 'string' } },
    },
    action: {
      description: 'A Server Action or an address for the form, so it works without script.',
      table: { type: { summary: 'string | ((formData: FormData) => void | Promise<void>)' } },
    },
    fields: {
      description: "Hidden inputs for the form, such as the post's or comment's name.",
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
})

/**
 * The panel as it opens after Report is pressed in the Options menu. Under 768px it is a sheet on
 * the bottom edge over a dimmed page, titled Report post, with the same round close button and
 * line as the Options sheet. From 768px it is a 480px panel in the middle of the screen over the
 * dimmed page. One required group of native radios asks why, with the community's rules first
 * and Reddit's after, then Cancel and Report. Nothing is picked: sending now would stop at the
 * browser's own "select one of these options" message.
 *
 * @summary choosing a reason: the community's rules, then Reddit's
 */
export const Choosing = meta.story({
  name: 'Choosing',
  play: async ({ canvas, canvasElement }) => {
    const { radios, sheet } = await expectReportPanel(canvasElement)
    await expect(radios).toHaveLength(COMMUNITY_RULES.length + SITE_RULES.length)
    await expect(radios.some((radio) => radio.checked)).toBe(false)
    await expect(canvas.getByRole('button', { name: 'Report' })).toHaveAttribute('type', 'submit')
    await expectApprovedLook(canvasElement, 'report-panel-choosing', {
      forcedStates: false,
      element: sheet,
    })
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
  args: { chosen: 'rule:Be kind', state: 'sending' },
  play: async ({ canvas, canvasElement }) => {
    await expectReportPanel(canvasElement)
    const report = canvas.getByRole('button', { name: 'Report' })
    await expect(report).toHaveAttribute('aria-disabled', 'true')
    await expect(report).toHaveAttribute('aria-busy', 'true')
    await expect(report).not.toBeDisabled()
    await expect(canvas.getByRole('radio', { name: 'Be kind to each other' })).toBeChecked()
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
    const { sheet } = await expectReportPanel(canvasElement)
    await expect(canvas.getByRole('status')).toHaveTextContent(
      'Thanks. We sent your report and hid this post for you.',
    )
    await expect(canvas.getByRole('button', { name: 'Done' })).toBeVisible()
    await expect(canvas.queryByRole('radio')).toBeNull()
    await expectApprovedLook(canvasElement, 'report-panel-sent', {
      forcedStates: false,
      element: sheet,
    })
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
  play: async ({ canvas, canvasElement }) => {
    await expectReportPanel(canvasElement)
    await expect(canvas.getByRole('alert')).toHaveTextContent(
      "Couldn't send your report. Try again.",
    )
    await expect(canvas.getByRole('radio', { name: 'Spam' })).toBeChecked()
    await expect(canvas.getByRole('button', { name: 'Report' })).toHaveAttribute('type', 'submit')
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
  play: async ({ canvas, canvasElement }) => {
    await expectReportPanel(canvasElement)
    await expect(canvas.getByRole('link', { name: 'Sign in again' })).toHaveAttribute(
      'href',
      '/api/auth/login?returnTo=%2Fr%2FPugLife',
    )
    await expect(canvas.queryByRole('radio')).toBeNull()
  },
})

/**
 * A community with no rules of its own offers only Reddit's, under one heading.
 *
 * @summary no community rules: Reddit's rules only
 */
export const NoCommunityRules = meta.story({
  name: 'No community rules',
  tags: HIDDEN,
  args: { communityRules: [] },
  play: async ({ canvas, canvasElement }) => {
    await expectReportPanel(canvasElement)
    await expect(canvas.queryByText('r/PugLife rules')).toBeNull()
    await expect(canvas.getByText('Reddit rules')).toBeVisible()
  },
})

/**
 * Sixteen community rules, one of them long, and Reddit's eight. The long name wraps inside its
 * row. The reasons scroll inside the panel, under the title and above the buttons, which stay in
 * reach. The page behind doesn't scroll (`app/styles/base.css`); a drag on the rows was checked on
 * an iOS simulator.
 *
 * @summary many rules: the list scrolls and the buttons stay
 */
export const ManyRules = meta.story({
  name: 'Many rules',
  tags: HIDDEN,
  args: { communityRules: MANY_RULES },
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

/** Opens the panel from a Report action on a comment, as a comment's row will. */
const commentStage = {
  render: (args: ReportPanelFormProps) => (
    <MenuStage>
      <Action
        aria-label="Report this comment"
        icon="report"
        place="comment"
        popoverTarget={args.id}
      />
      <ReportPanel {...args} />
    </MenuStage>
  ),
}

/**
 * The panel opened on a comment: titled Report comment, it asks why the reader is reporting
 * this comment, with the community's rules first and Reddit's after, then Cancel and Report.
 * Nothing is picked, so sending now would stop at the browser's own "select one of these
 * options" message.
 *
 * @summary reporting a comment: the comment wording and the same rules
 */
export const Comment = meta.story({
  ...commentStage,
  name: 'Comment',
  tags: HIDDEN,
  args: { subject: 'comment' },
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    await expect(panel.querySelector('[id$="-title"]')).toHaveTextContent('Report comment')
    await expect(canvas.getByText('Why are you reporting this comment?')).toBeVisible()
    await expect(canvas.queryByText('Why are you reporting this post?')).toBeNull()
    await expect(canvas.getByRole('button', { name: 'Report' })).toHaveAttribute('type', 'submit')
  },
})

/**
 * Reddit took the report on a comment. The status line says the report was sent, with no note
 * that a post is hidden, and Done replaces the form.
 *
 * @summary a comment report sent: thanks, without the post note
 */
export const CommentSent = meta.story({
  ...commentStage,
  name: 'Comment sent',
  tags: HIDDEN,
  args: { state: 'sent', subject: 'comment' },
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    await expect(panel.querySelector('[id$="-title"]')).toHaveTextContent('Report comment')
    await expect(canvas.getByRole('status')).toHaveTextContent(/^Thanks\. We sent your report\.$/)
    await expect(canvas.getByRole('button', { name: 'Done' })).toBeVisible()
    await expect(canvas.queryByRole('radio')).toBeNull()
  },
})
