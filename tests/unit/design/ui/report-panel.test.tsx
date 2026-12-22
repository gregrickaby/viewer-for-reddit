// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SignInAgainPanel } from '@/components/design/shell/sign-in-again-panel'
import {
  ReportPanel,
  type ReportPanelFormProps,
  type ReportReason,
} from '@/components/design/ui/report-panel'
import { renderServer } from '@/tests/helpers/render-server'

afterEach(cleanup)

const COMMUNITY: ReportReason[] = [
  { value: 'rule:Be kind', label: 'Be kind' },
  { value: 'rule:No spam', label: 'No spam' },
]
const SITE: ReportReason[] = [
  { value: 'site:Spam', label: 'Spam' },
  { value: 'site:Harassment', label: 'Harassment' },
]

function panel(props: Partial<ReportPanelFormProps> = {}) {
  return (
    <ReportPanel
      action="/report"
      communityName="r/PugLife"
      communityRules={COMMUNITY}
      id="report-a"
      siteRules={SITE}
      state="choosing"
      {...props}
    />
  )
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

  it('offers one required group of native radios under a legend, community rules first', () => {
    const { container } = render(panel())
    const group = screen.getByRole('group', { name: /reporting/i, hidden: true })
    expect(group.tagName).toBe('FIELDSET')
    const radios = [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
    expect(radios.map((radio) => radio.value)).toEqual([
      'rule:Be kind',
      'rule:No spam',
      'site:Spam',
      'site:Harassment',
    ])
    expect(new Set(radios.map((radio) => radio.name))).toEqual(new Set(['reason']))
    expect(radios.every((radio) => radio.required)).toBe(true)
    expect(screen.getByText('r/PugLife rules')).toBeTruthy()
    expect(screen.getByText('Reddit rules')).toBeTruthy()
  })

  it('leaves out the community group when the community has no rules', () => {
    const { container } = render(panel({ communityRules: [] }))
    expect(screen.queryByText('r/PugLife rules')).toBeNull()
    expect(container.querySelectorAll('input[type="radio"]')).toHaveLength(2)
  })

  it('is a form that posts to its action with its hidden fields, so it works without script', () => {
    const { container } = render(
      panel({ fields: <input name="id" type="hidden" value="t3_abc" /> }),
    )
    const form = container.querySelector('form')!
    expect(form.getAttribute('action')).toBe('/report')
    expect(form.getAttribute('method')).toBe('post')
    expect(form.querySelector('input[name="id"]')).not.toBeNull()
    const submit = screen.getByRole('button', { name: 'Report', hidden: true })
    expect(submit.getAttribute('type')).toBe('submit')
    expect(form.hasAttribute('novalidate')).toBe(false)
  })

  it('sets no method on a form whose action is a function', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { container } = render(panel({ action: async () => {} }))
    expect(container.querySelector('form')?.hasAttribute('method')).toBe(false)
    expect(error).not.toHaveBeenCalled()
    error.mockRestore()
  })

  it('runs a function action once when the form is submitted twice before it settles', async () => {
    let finish = () => {}
    const action = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve
        }),
    )
    const { container } = render(panel({ action, chosen: 'site:Spam' }))
    const form = container.querySelector('form')!
    await act(async () => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    expect(action).toHaveBeenCalledTimes(1)
    await act(async () => finish())
    await act(async () => {
      fireEvent.submit(form)
    })
    expect(action).toHaveBeenCalledTimes(2)
  })

  it('does not guard a string action, so a page restored from cache still sends', () => {
    const { container } = render(panel({ action: '/report', chosen: 'site:Spam' }))
    const form = container.querySelector('form')!
    const first = fireEvent.submit(form)
    const second = fireEvent.submit(form)
    expect(first && second).toBe(true)
  })

  it('stops a submit while the caller says it is sending', async () => {
    const action = vi.fn()
    const { container } = render(panel({ action, chosen: 'site:Spam', state: 'sending' }))
    await act(async () => {
      fireEvent.submit(container.querySelector('form')!)
    })
    expect(action).not.toHaveBeenCalled()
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
    const { container } = render(panel({ chosen: 'rule:No spam', state: 'sending' }))
    const submit = screen.getByRole('button', { name: 'Report', hidden: true }) as HTMLButtonElement
    expect(submit.disabled).toBe(false)
    expect(submit.getAttribute('type')).toBe('button')
    expect(submit.getAttribute('aria-disabled')).toBe('true')
    expect(submit.getAttribute('aria-busy')).toBe('true')
    expect(screen.getByRole('button', { name: 'Cancel', hidden: true })).toBeTruthy()
    expect(container.querySelector('fieldset')?.disabled).toBe(false)
  })

  it('while sending, keeps the chosen radio enabled for focus and locks the others', () => {
    const { container } = render(panel({ chosen: 'rule:No spam', state: 'sending' }))
    const radios = [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
    expect(radios.filter((radio) => !radio.disabled).map((radio) => radio.value)).toEqual([
      'rule:No spam',
    ])
  })

  it('while sending, puts a disabled submit button first so Enter on a radio sends nothing', () => {
    const { container } = render(panel({ chosen: 'rule:No spam', state: 'sending' }))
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
    render(panel({ communityRules: [], siteRules: [] }))
    expect(
      (screen.getByRole('button', { name: 'Report', hidden: true }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('names the community group by its name, and by a plain word when the name is empty', () => {
    const { unmount } = render(panel({ communityName: '' }))
    expect(screen.getByText('Community rules')).toBeTruthy()
    unmount()
    render(panel({ communityName: undefined }))
    expect(screen.getByText('Community rules')).toBeTruthy()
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
        chosen: 'rule:Be kind',
        error: "Couldn't send your report. Try again.",
        state: 'failed',
      }),
    )
    expect(screen.getByRole('alert', { hidden: true }).textContent).toBe(
      "Couldn't send your report. Try again.",
    )
    expect(
      (screen.getByRole('radio', { name: 'Be kind', hidden: true }) as HTMLInputElement)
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

describe('report panel for a comment', () => {
  it('is titled Report comment and asks about a comment', () => {
    const { container } = render(panel({ subject: 'comment' }))
    expect(container.querySelector('#report-a-title')?.textContent).toBe('Report comment')
    expect(screen.getByText('Why are you reporting this comment?')).toBeTruthy()
    expect(screen.queryByText('Why are you reporting this post?')).toBeNull()
  })

  it('after sending, says the report was sent and leaves out the post being hidden', () => {
    render(panel({ state: 'sent', subject: 'comment' }))
    expect(screen.getByRole('status', { hidden: true }).textContent).toBe(
      'Thanks. We sent your report.',
    )
  })

  it('is titled Report comment when it asks the reader to sign in again', () => {
    const { container } = render(
      <ReportPanel id="report-a" signInHref="/login" state="sign-in" subject="comment" />,
    )
    expect(container.querySelector('#report-a-title')?.textContent).toBe('Report comment')
    expect(container.textContent).toContain('To report comments, sign in again.')
    expect(container.textContent).not.toContain('posts')
  })
})

describe('report panel focus', () => {
  it('moves focus to Done when the report is sent, since Report is gone', () => {
    const { rerender } = render(panel({ chosen: 'rule:Be kind', state: 'sending' }))
    const report = screen.getByRole('button', { name: 'Report', hidden: true })
    report.focus()
    expect(document.activeElement).toBe(report)
    rerender(panel({ chosen: 'rule:Be kind', state: 'sent' }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Done', hidden: true }))
  })

  it('keeps the same Report button, and so its focus, from sending to failed', () => {
    const { rerender } = render(panel({ chosen: 'rule:Be kind', state: 'sending' }))
    const report = screen.getByRole('button', { name: 'Report', hidden: true })
    report.focus()
    rerender(panel({ chosen: 'rule:Be kind', state: 'failed' }))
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
