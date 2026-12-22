// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { SignInAgainPanel } from '@/components/design/shell/sign-in-again-panel'
import {
  ReportPanel,
  type ReportPanelFormProps,
  type ReportReason,
} from '@/components/design/ui/report-panel'
import { renderServer } from '@/tests/helpers/render-server'

afterEach(cleanup)

const SITE: ReportReason[] = [
  { value: 'site:Spam', label: 'Spam' },
  { value: 'site:Harassment', label: 'Harassment' },
]

function panel(props: Partial<ReportPanelFormProps> = {}) {
  return <ReportPanel id="report-a" siteRules={SITE} state="choosing" {...props} />
}

describe('report panel', () => {
  it('is a labelled popover titled Report post that a button can open and close with no script', () => {
    const { container } = render(panel())
    const dialog = container.querySelector('[popover]')!
    expect(dialog.tagName).toBe('DIALOG')
    expect(dialog.id).toBe('report-a')
    expect(dialog.getAttribute('aria-labelledby')).toBe('report-a-title')
    expect(container.querySelector('#report-a-title')?.textContent).toBe('Report post')
    expect(
      container.querySelector('button[aria-label="Close"]')?.getAttribute('popovertarget'),
    ).toBe('report-a')
  })

  it('offers one required group of native radios under a legend', () => {
    const { container } = render(panel())
    const group = screen.getByRole('group', { name: /reporting/i, hidden: true })
    expect(group.tagName).toBe('FIELDSET')
    const radios = [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
    expect(radios.map((radio) => radio.value)).toEqual(['site:Spam', 'site:Harassment'])
    expect(new Set(radios.map((radio) => radio.name))).toEqual(new Set(['reason']))
    expect(radios.every((radio) => radio.required)).toBe(true)
    expect(screen.getByText('Reddit rules')).toBeTruthy()
  })

  it('is a form with its hidden fields that the browser checks before a send', () => {
    const { container } = render(
      panel({ fields: <input name="id" type="hidden" value="t3_abc" /> }),
    )
    const form = container.querySelector('form')!
    expect(form.querySelector('input[name="id"]')).not.toBeNull()
    const submit = screen.getByRole('button', { name: 'Report', hidden: true })
    expect(submit.getAttribute('type')).toBe('submit')
    expect(form.hasAttribute('novalidate')).toBe(false)
  })

  it('has Cancel close the panel without submitting', () => {
    render(panel())
    const cancel = screen.getByRole('button', { name: 'Cancel', hidden: true })
    expect(cancel.getAttribute('type')).toBe('button')
    expect(cancel.getAttribute('popovertarget')).toBe('report-a')
    expect(cancel.getAttribute('popovertargetaction')).toBe('hide')
  })

  it('keeps the chosen reason checked', () => {
    render(panel({ chosen: 'site:Spam' }))
    expect(
      (screen.getByRole('radio', { name: 'Spam', hidden: true }) as HTMLInputElement)
        .defaultChecked,
    ).toBe(true)
  })

  it('has an empty status region while choosing, so a later message is announced', () => {
    render(panel())
    const status = screen.getByRole('status', { hidden: true })
    expect(status.textContent).toBe('')
    expect(screen.queryByRole('alert', { hidden: true })).toBeNull()
  })

  it('while sending, shows Report as busy, keeps it focusable and stops a second press', () => {
    const { container } = render(panel({ chosen: 'site:Harassment', state: 'sending' }))
    const submit = screen.getByRole('button', { name: 'Report', hidden: true }) as HTMLButtonElement
    expect(submit.disabled).toBe(false)
    expect(submit.getAttribute('type')).toBe('button')
    expect(submit.getAttribute('aria-disabled')).toBe('true')
    expect(submit.getAttribute('aria-busy')).toBe('true')
    expect(screen.getByRole('button', { name: 'Cancel', hidden: true })).toBeTruthy()
    expect(container.querySelector('fieldset')?.disabled).toBe(false)
  })

  it('while sending, keeps the chosen radio enabled for focus and locks the others', () => {
    const { container } = render(panel({ chosen: 'site:Harassment', state: 'sending' }))
    const radios = [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
    expect(radios.filter((radio) => !radio.disabled).map((radio) => radio.value)).toEqual([
      'site:Harassment',
    ])
  })

  it('while sending, puts a disabled submit button first so Enter on a radio sends nothing', () => {
    const { container } = render(panel({ chosen: 'site:Harassment', state: 'sending' }))
    const first = container.querySelector<HTMLButtonElement>('form button[type="submit"]')!
    expect(first.disabled).toBe(true)
    expect(first.hidden).toBe(true)
    expect(
      first.compareDocumentPosition(screen.getByRole('button', { name: 'Report', hidden: true })),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('has no extra submit button when not sending', () => {
    const { container } = render(panel())
    expect(container.querySelectorAll('form button[type="submit"]')).toHaveLength(1)
  })

  it('turns Report off when there is no reason to pick', () => {
    render(panel({ siteRules: [] }))
    expect(
      (screen.getByRole('button', { name: 'Report', hidden: true }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('after sending, says the report was sent and the post is hidden, in the status region', () => {
    render(panel({ state: 'sent' }))
    expect(screen.getByRole('status', { hidden: true }).textContent).toBe(
      'Thanks. We sent your report and hid this post for you.',
    )
    expect(screen.queryByRole('radio', { hidden: true })).toBeNull()
    const done = screen.getByRole('button', { name: 'Done', hidden: true })
    expect(done.getAttribute('popovertargetaction')).toBe('hide')
  })

  it('after a failure, announces why, keeps the choice and lets the reader send again', () => {
    render(
      panel({
        chosen: 'site:Spam',
        error: "Couldn't send your report. Try again.",
        state: 'failed',
      }),
    )
    expect(screen.getByRole('alert', { hidden: true }).textContent).toBe(
      "Couldn't send your report. Try again.",
    )
    expect(
      (screen.getByRole('radio', { name: 'Spam', hidden: true }) as HTMLInputElement)
        .defaultChecked,
    ).toBe(true)
    expect(screen.getByRole('button', { name: 'Report', hidden: true }).getAttribute('type')).toBe(
      'submit',
    )
  })

  it('says something when a failure comes with no message', () => {
    render(panel({ state: 'failed' }))
    expect(screen.getByRole('alert', { hidden: true }).textContent).toContain('Try again')
  })

  it('asks the reader to sign in again, with the link given and no form', () => {
    const { container } = render(
      <ReportPanel
        id="report-a"
        signInHref="/api/auth/login?returnTo=%2Fr%2FPugLife"
        state="sign-in"
      />,
    )
    const link = screen.getByRole('link', { name: 'Sign in again', hidden: true })
    expect(link.getAttribute('href')).toBe('/api/auth/login?returnTo=%2Fr%2FPugLife')
    expect(container.querySelector('form')).toBeNull()
    expect(container.querySelector('[popover]')?.id).toBe('report-a')
    expect(container.textContent).toContain('report posts')
  })

  it('renders on the server with the panel closed and the radios in the HTML', async () => {
    const html = await renderServer(panel())
    expect(html).toContain('popover="auto"')
    expect(html).toMatch(/<input [^>]*type="radio"[^>]*name="reason"/)
  })
})

describe('report panel focus', () => {
  it('moves focus to Done when the report is sent, since Report is gone', () => {
    const { rerender } = render(panel({ chosen: 'site:Spam', state: 'sending' }))
    const report = screen.getByRole('button', { name: 'Report', hidden: true })
    report.focus()
    expect(document.activeElement).toBe(report)
    rerender(panel({ chosen: 'site:Spam', state: 'sent' }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Done', hidden: true }))
  })

  it('keeps the same Report button, and so its focus, from sending to failed', () => {
    const { rerender } = render(panel({ chosen: 'site:Spam', state: 'sending' }))
    const report = screen.getByRole('button', { name: 'Report', hidden: true })
    report.focus()
    rerender(panel({ chosen: 'site:Spam', state: 'failed' }))
    expect(screen.getByRole('button', { name: 'Report', hidden: true })).toBe(report)
    expect(document.activeElement).toBe(report)
  })

  it('moves focus to Cancel, the safe choice, when the form gives way to sign in again', () => {
    const { rerender } = render(panel({ state: 'sending' }))
    screen.getByRole('button', { name: 'Report', hidden: true }).focus()
    rerender(<ReportPanel id="report-a" signInHref="/login" state="sign-in" />)
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Cancel', hidden: true }),
    )
  })
})

describe('sign in again panel', () => {
  it('serves Hide with its own title and wording', () => {
    const { container } = render(
      <SignInAgainPanel action="hide" id="hide-a" signInHref="/api/auth/login" />,
    )
    expect(container.querySelector('#hide-a-title')?.textContent).toBe('Hide post')
    expect(container.textContent).toContain('hide posts')
    const dialog = container.querySelector<HTMLElement>('[popover]')!
    expect(
      within(dialog)
        .getByRole('link', { name: 'Sign in again', hidden: true })
        .getAttribute('href'),
    ).toBe('/api/auth/login')
    expect(within(dialog).getByRole('button', { name: 'Cancel', hidden: true })).toBeTruthy()
  })
})
