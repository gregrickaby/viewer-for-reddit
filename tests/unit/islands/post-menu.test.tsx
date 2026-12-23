import type { ReactNode } from 'react'
// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

type Result = ActionResult<unknown>
interface Call {
  data: Record<string, string>
  settle: (result: Result) => void
}
const calls: Record<'setHidden' | 'setFollowed' | 'report' | 'vote' | 'setSaved', Call[]> = {
  setHidden: [],
  setFollowed: [],
  report: [],
  vote: [],
  setSaved: [],
}
function pending(name: keyof typeof calls) {
  return vi.fn((formData: FormData) => {
    return new Promise<Result>((resolve, reject) => {
      const call = {
        data: Object.fromEntries(formData) as Record<string, string>,
        settle: resolve,
        reject,
      }
      calls[name].push(call)
    })
  })
}
const setHidden = pending('setHidden')
const setFollowed = pending('setFollowed')
const report = pending('report')
const vote = pending('vote')
const setSaved = pending('setSaved')
vi.mock('@/app/actions/things', () => ({
  setHidden,
  setFollowed,
  report,
  copyMarkdown: vi.fn(),
  vote,
  setSaved,
}))
const deleteThing = vi.fn<(formData: FormData) => Promise<Result>>()
vi.mock('@/app/actions/comments', () => ({ deleteThing }))
const toast = vi.fn()
vi.mock('@/lib/browser/toasts', () => ({ toast }))

const { PostCardHost } = await import('@/components/islands/post-card-host')
const { PostMenu } = await import('@/components/islands/post-menu')
const { Save } = await import('@/components/islands/save')
const { Vote } = await import('@/components/islands/vote')
const { forgetKept } = await import('@/components/islands/kept')

const ok: Result = { ok: true, data: {} }
const failure: Result = { ok: false, error: { code: 'REDDIT', message: 'Reddit said no.' } }
const needsScope: Result = { ok: false, error: { code: 'SCOPE', message: 'Sign in again.' } }

function show(removal: 'removed' | 'deleted' | null = null) {
  return render(
    <PostCardHost fullname="t3_abc" id="abc">
      <article>
        <p>The card</p>
        <PostMenu fullname="t3_abc" id="abc" permalink="/r/pics/comments/abc/x" removal={removal} />
      </article>
    </PostCardHost>,
  )
}

const press = (name: string) => act(async () => fireEvent.click(screen.getByText(name)))
const last = (name: keyof typeof calls) => calls[name].at(-1)!
const settle = (name: keyof typeof calls, result: Result) =>
  act(async () => last(name).settle(result))

it("names the post in the menu button's accessible name", () => {
  render(<h2 id="post-title-abc">First fern</h2>)
  show()
  expect(screen.getByRole('button', { name: 'More First fern' })).toBeTruthy()
})

beforeEach(() => {
  // These tests share fullnames, and what Reddit confirmed is kept for the life of the tab.
  forgetKept()
  for (const list of Object.values(calls)) list.length = 0
  for (const mock of [setHidden, setFollowed, report, toast]) mock.mockClear()
  // happy-dom has no popover API: record what the host asks of it.
  HTMLElement.prototype.showPopover = function (this: HTMLElement) {
    this.setAttribute('data-open', '')
  }
  HTMLElement.prototype.hidePopover = function (this: HTMLElement) {
    this.removeAttribute('data-open')
    this.dispatchEvent(Object.assign(new Event('toggle'), { newState: 'closed' }))
  }
  const matches = HTMLElement.prototype.matches
  HTMLElement.prototype.matches = function (this: HTMLElement, selector: string) {
    return selector === ':popover-open'
      ? this.hasAttribute('data-open')
      : matches.call(this, selector)
  } as typeof HTMLElement.prototype.matches
})
afterEach(async () => {
  for (const name of Object.keys(calls) as (keyof typeof calls)[]) {
    for (const call of calls[name]) await act(async () => call.settle(ok))
  }
  cleanup()
})

describe('the menu rows', () => {
  it('lists Follow post, Hide, Report, Copy as Markdown and Open on Reddit, in that order', () => {
    show()
    const rows = [...document.querySelectorAll('[id="post-menu-abc"] li')].map(
      (li) => li.textContent,
    )
    expect(rows).toEqual(['Follow post', 'Hide', 'Report', 'Copy as Markdown', 'Open on Reddit'])
    expect(screen.getByText('Open on Reddit').closest('a')!.getAttribute('href')).toBe(
      'https://www.reddit.com/r/pics/comments/abc/x',
    )
  })

  it('leaves out Report for a post that is gone and Copy as Markdown for a deleted one', () => {
    show('deleted')
    expect(screen.queryByText('Report')).toBeNull()
    expect(screen.queryByText('Copy as Markdown')).toBeNull()
  })
})

describe('Follow post', () => {
  it('shows Following at once and keeps it when Reddit agrees', async () => {
    show()
    await press('Follow post')
    expect(screen.getByText('Following')).toBeTruthy()
    expect(calls.setFollowed[0]!.data).toEqual({ id: 't3_abc', followed: 'true' })
    await settle('setFollowed', ok)
    expect(screen.getByText('Following')).toBeTruthy()
  })

  it('goes back and says so when Reddit refuses', async () => {
    show()
    await press('Follow post')
    await settle('setFollowed', failure)
    expect(screen.getByText('Follow post')).toBeTruthy()
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'Reddit said no.' })
  })

  it('goes back and says so when the request is dropped', async () => {
    show()
    await press('Follow post')
    await act(async () => {
      last('setFollowed').settle({
        ok: false,
        error: { code: 'UNAVAILABLE', message: "Couldn't reach the server. Try again." },
      })
    })
    expect(screen.getByText('Follow post')).toBeTruthy()
    expect(toast).toHaveBeenCalledWith({
      tone: 'error',
      message: "Couldn't reach the server. Try again.",
    })
  })
})

describe('Hide and Undo', () => {
  it('swaps the card for "Post hidden" at once, with focus on Undo', async () => {
    show()
    await press('Hide')
    expect(screen.queryByText('The card')).toBeNull()
    expect(screen.getByText('Post hidden')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Undo' }))
    expect(calls.setHidden[0]!.data).toEqual({ id: 't3_abc', hidden: 'true' })
    await settle('setHidden', ok)
    expect(screen.getByText('Post hidden')).toBeTruthy()
  })

  it('keeps the post page\'s back link above "Post hidden"', async () => {
    render(
      <PostCardHost back={<a href="#back">Back to r/pics</a>} fullname="t3_abc" id="abc">
        <article>
          <PostMenu fullname="t3_abc" id="abc" permalink="/r/pics/comments/abc/x" removal={null} />
        </article>
      </PostCardHost>,
    )
    expect(screen.queryByRole('link', { name: 'Back to r/pics' })).toBeNull()
    await press('Hide')
    expect(screen.getByRole('link', { name: 'Back to r/pics' })).toBeTruthy()
    await settle('setHidden', ok)
  })

  it('brings the card back on Undo, with focus on the "..." button', async () => {
    show()
    await press('Hide')
    await settle('setHidden', ok)
    await press('Undo')
    expect(calls.setHidden[1]!.data).toEqual({ id: 't3_abc', hidden: 'false' })
    expect(screen.getByRole('button', { name: 'Undo' }).getAttribute('aria-busy')).toBe('true')
    await settle('setHidden', ok)
    expect(screen.getByText('The card')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'More' }))
  })

  it('sends one request however fast Hide is pressed', async () => {
    show()
    const hide = screen.getByText('Hide')
    await act(async () => {
      fireEvent.click(hide)
      fireEvent.click(hide)
      fireEvent.click(hide)
    })
    expect(calls.setHidden).toHaveLength(1)
  })

  it('sends one request however fast Undo is pressed', async () => {
    show()
    await press('Hide')
    await settle('setHidden', ok)
    const undo = screen.getByRole('button', { name: 'Undo' })
    await act(async () => {
      fireEvent.click(undo)
      fireEvent.click(undo)
    })
    expect(calls.setHidden).toHaveLength(2)
  })

  it('unhides after a Hide that is still in flight, and ends with the card where Reddit has it', async () => {
    show()
    await press('Hide')
    await press('Undo')
    // Hide is still the only request; Undo waits for it.
    expect(calls.setHidden).toHaveLength(1)
    await settle('setHidden', ok)
    expect(calls.setHidden).toHaveLength(2)
    expect(calls.setHidden[1]!.data.hidden).toBe('false')
    await settle('setHidden', ok)
    expect(screen.getByText('The card')).toBeTruthy()
    expect(calls.setHidden).toHaveLength(2)
  })

  it('keeps the card when Hide fails while Undo is waiting, and sends nothing more', async () => {
    show()
    await press('Hide')
    await press('Undo')
    await settle('setHidden', failure)
    expect(calls.setHidden).toHaveLength(1)
    expect(screen.getByText('The card')).toBeTruthy()
  })

  it('puts the card back and says so when Hide fails', async () => {
    show()
    await press('Hide')
    await settle('setHidden', failure)
    expect(screen.getByText('The card')).toBeTruthy()
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'Reddit said no.' })
  })

  it('keeps "Post hidden" and says so when Undo fails', async () => {
    show()
    await press('Hide')
    await settle('setHidden', ok)
    await press('Undo')
    await settle('setHidden', failure)
    expect(screen.getByText('Post hidden')).toBeTruthy()
    expect(screen.getByRole('alert', { hidden: true }).textContent).toBe(
      "Couldn't undo. Try again.",
    )
    expect(screen.getByRole('button', { name: 'Undo' }).getAttribute('aria-busy')).toBeNull()
  })

  it('puts the card back when the request never gets an answer', async () => {
    show()
    await press('Hide')
    const call = last('setHidden') as Call & { reject: (error: unknown) => void }
    await act(async () => call.reject(new TypeError('Failed to fetch')))
    expect(screen.getByText('The card')).toBeTruthy()
    expect(toast).toHaveBeenCalledWith({
      tone: 'error',
      message: "Couldn't reach the server. Try again.",
    })
  })

  it('asks the reader to sign in again, with a link back to this page, when the session lacks the permission', async () => {
    show()
    await press('Hide')
    await settle('setHidden', needsScope)
    expect(screen.getByText('The card')).toBeTruthy()
    const link = screen.getByRole('link', { name: 'Sign in again', hidden: true })
    expect(link.getAttribute('href')).toBe(
      `/api/auth/login?next=${encodeURIComponent(location.pathname + location.search)}`,
    )
    expect(document.getElementById('hide-abc')?.hasAttribute('data-open')).toBe(true)
    expect(toast).not.toHaveBeenCalled()
  })
})

describe('focus after a panel closes', () => {
  const more = () => screen.getByRole('button', { name: 'More' })

  it.each(['Escape', 'Cancel'])(
    'goes back to "..." when the report panel closes by %s',
    async () => {
      show()
      await press('Report')
      const panel = document.getElementById('report-abc')!
      // The browser has nothing left to return focus to: the menu row is gone.
      ;(document.activeElement as HTMLElement | null)?.blur()
      await act(async () => panel.hidePopover())
      expect(document.activeElement).toBe(more())
    },
  )

  it('goes back to "..." when the sign-in panel for Hide closes', async () => {
    show()
    await press('Hide')
    await settle('setHidden', needsScope)
    const panel = document.getElementById('hide-abc')!
    panel.querySelector<HTMLElement>('[aria-label="Close"]')!.focus()
    await act(async () => panel.hidePopover())
    expect(document.activeElement).toBe(more())
  })

  it('goes back to "..." when focus is on the page body', async () => {
    show()
    await press('Report')
    const panel = document.getElementById('report-abc')!
    ;(document.activeElement as HTMLElement | null)?.blur()
    await act(async () => panel.hidePopover())
    expect(document.activeElement).toBe(more())
  })

  it('goes back to "..." when the panel is closed while a report is sending', async () => {
    show()
    await press('Report')
    const panel = document.getElementById('report-abc')!
    fireEvent.click(within(panel).getByLabelText('Spam'))
    await act(async () => fireEvent.submit(panel.querySelector('form')!))
    panel.querySelector<HTMLElement>('[aria-label="Close"]')!.focus()
    await act(async () => panel.hidePopover())
    expect(document.activeElement).toBe(more())
  })

  it('leaves focus where the reader put it', async () => {
    show()
    await press('Report')
    const panel = document.getElementById('report-abc')!
    const elsewhere = document.createElement('button')
    document.body.append(elsewhere)
    elsewhere.focus()
    await act(async () => panel.hidePopover())
    expect(document.activeElement).toBe(elsewhere)
    elsewhere.remove()
  })

  it('returns to "..." when Hide fails and the Undo row goes away', async () => {
    show()
    await press('Hide')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Undo' }))
    await settle('setHidden', failure)
    expect(document.activeElement).toBe(more())
  })
})

describe('Report', () => {
  const open = async () => {
    await press('Report')
    return document.getElementById('report-abc')!
  }
  const send = async (reason = 'Spam') => {
    const panel = document.getElementById('report-abc')!
    fireEvent.click(within(panel).getByLabelText(reason))
    await act(async () => fireEvent.submit(panel.querySelector('form')!))
  }

  it('mounts the panel only once Report is pressed, and opens it', async () => {
    show()
    expect(document.getElementById('report-abc')).toBeNull()
    const panel = await open()
    expect(panel.hasAttribute('data-open')).toBe(true)
    expect(within(panel).getAllByRole('radio', { hidden: true }).length).toBeGreaterThan(1)
  })

  it('sends the reason once and hides the card without a hide request', async () => {
    show()
    await open()
    await send('Harassment')
    await send('Harassment')
    expect(calls.report).toHaveLength(1)
    expect(calls.report[0]!.data).toEqual({ id: 't3_abc', reason: 'Harassment' })
    await settle('report', ok)
    expect(screen.queryByText('The card')).toBeNull()
    expect(screen.getByText('Post hidden')).toBeTruthy()
    expect(screen.getByRole('status', { hidden: true }).textContent).toContain(
      'We sent your report',
    )
    expect(calls.setHidden).toHaveLength(0)
  })

  it('brings the reported post back with Undo, which is one unhide request', async () => {
    show()
    await open()
    await send()
    await settle('report', ok)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Undo' })))
    expect(calls.setHidden).toHaveLength(1)
    expect(calls.setHidden[0]!.data).toEqual({ id: 't3_abc', hidden: 'false' })
  })

  it('keeps the form and says so when Reddit refuses', async () => {
    show()
    await open()
    await send()
    await settle('report', failure)
    expect(screen.getByText('The card')).toBeTruthy()
    expect(screen.getByRole('alert', { hidden: true }).textContent).toBe('Reddit said no.')
    expect((screen.getByLabelText('Spam') as HTMLInputElement).checked).toBe(true)
  })

  it('says so when the request never gets an answer', async () => {
    show()
    await open()
    await send()
    const call = last('report') as Call & { reject: (error: unknown) => void }
    await act(async () => call.reject(new TypeError('Failed to fetch')))
    expect(screen.getByRole('alert', { hidden: true }).textContent).toBe(
      "Couldn't reach the server. Try again.",
    )
  })

  it('asks the reader to sign in again when the session lacks the permission', async () => {
    show()
    await open()
    await send()
    await settle('report', needsScope)
    expect(
      screen.getByRole('link', { name: 'Sign in again', hidden: true }).getAttribute('href'),
    ).toContain('/api/auth/login?next=')
    expect(screen.getByText('The card')).toBeTruthy()
  })

  it('goes when it closes, and a second press mounts a fresh one', async () => {
    show()
    const panel = await open()
    await act(async () => panel.hidePopover())
    expect(document.getElementById('report-abc')).toBeNull()
    await act(async () => fireEvent.click(screen.getByText('Report')))
    expect(document.getElementById('report-abc')!.hasAttribute('data-open')).toBe(true)
  })
})

describe('the card while it is hidden', () => {
  it('comes back from Undo with the vote and save it had, confirmed before or after', async () => {
    render(
      <PostCardHost fullname="t3_abc" id="abc">
        <article>
          <Vote fullname="t3_abc" hideScore={false} likes={0} score={10} />
          <Save fullname="t3_abc" saved={false} />
          <PostMenu fullname="t3_abc" id="abc" permalink="/r/pics/comments/abc/x" removal={null} />
        </article>
      </PostCardHost>,
    )
    const pressed = (name: string | RegExp) =>
      screen.getByRole('button', { name }).getAttribute('aria-pressed')
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /^Upvote/ })))
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save' })))
    // Reddit answers the vote while the card shows, and the save once it is gone.
    await settle('vote', { ok: true, data: { likes: 1 } })
    await press('Hide')
    expect(document.querySelector('article')).toBeNull()
    await settle('setSaved', { ok: true, data: { saved: true } })
    await settle('setHidden', ok)
    await press('Undo')
    await settle('setHidden', ok)
    expect(pressed(/^Upvote/)).toBe('true')
    expect(screen.getByRole('button', { name: 'Saved' })).toBeTruthy()
    expect(screen.getByText('11')).toBeTruthy()
  })

  it('shows the server score over a kept vote, and votes from it', async () => {
    const host = (score: number, saved: boolean) => (
      <PostCardHost fullname="t3_abc" id="abc">
        <Vote fullname="t3_abc" hideScore={false} key={`0:${score}`} likes={0} score={score} />
        <Save fullname="t3_abc" key={String(saved)} saved={saved} />
      </PostCardHost>
    )
    const upvote = () => screen.getByRole('button', { name: /^Upvote/ })
    const save = () => screen.getByRole('button', { name: /^Saved?$/ })
    const view = render(host(100, false))
    await act(async () => fireEvent.click(upvote()))
    await act(async () => fireEvent.click(save()))
    await settle('vote', { ok: true, data: { likes: 1 } })
    await settle('setSaved', { ok: true, data: { saved: true } })
    await act(async () => view.rerender(host(250, false)))
    expect(screen.getByText('250')).toBeTruthy()
    expect(upvote().getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
    await act(async () => fireEvent.click(upvote()))
    expect(last('vote').data).toMatchObject({ current: '0', target: '1' })
    await settle('vote', failure)
  })

  it('does not bring an old vote back when the server sends its old values again', async () => {
    const host = (score: number, likes: 0 | 1) => (
      <PostCardHost fullname="t3_abc" id="abc">
        <Vote
          fullname="t3_abc"
          hideScore={false}
          key={`${likes}:${score}`}
          likes={likes}
          score={score}
        />
      </PostCardHost>
    )
    const upvote = () => screen.getByRole('button', { name: /^Upvote/ })
    const view = render(host(100, 0))
    await act(async () => fireEvent.click(upvote()))
    await settle('vote', { ok: true, data: { likes: 1 } })
    await act(async () => view.rerender(host(101, 1)))
    await act(async () => view.rerender(host(100, 0)))
    expect(screen.getByText('100')).toBeTruthy()
    expect(upvote().getAttribute('aria-pressed')).toBe('false')
  })

  it('keeps a vote confirmed after the server sends a newer score', async () => {
    const host = (score: number) => (
      <PostCardHost fullname="t3_abc" id="abc">
        <Vote fullname="t3_abc" hideScore={false} key={`0:${score}`} likes={0} score={score} />
      </PostCardHost>
    )
    const upvote = () => screen.getByRole('button', { name: /^Upvote/ })
    const view = render(host(100))
    await act(async () => fireEvent.click(upvote()))
    // Read before Reddit had the vote.
    await act(async () => view.rerender(host(101)))
    await settle('vote', { ok: true, data: { likes: 1 } })
    expect(upvote().getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('102')).toBeTruthy()
    await act(async () => fireEvent.click(upvote()))
    expect(last('vote').data).toMatchObject({ current: '1', target: '1' })
  })

  it('opens the report panel again while a report is still sending', async () => {
    show()
    await press('Report')
    const panel = document.getElementById('report-abc')!
    fireEvent.click(within(panel).getByLabelText('Spam'))
    await act(async () => fireEvent.submit(panel.querySelector('form')!))
    await act(async () => panel.hidePopover())
    await act(async () => fireEvent.click(screen.getAllByText('Report')[0]!))
    expect(panel.hasAttribute('data-open')).toBe(true)
  })
})

describe('a panel left open in a card', () => {
  it('closes when the card is hidden', async () => {
    show()
    const menu = document.querySelector<HTMLElement>('[popover]')!
    menu.showPopover()
    await press('Hide')
    expect(menu.hasAttribute('data-open')).toBe(false)
  })
})

describe('Delete post', () => {
  /** Each test deletes a post of its own: a deleted post stays gone for the life of the tab. */
  function mine(id: string, back?: ReactNode) {
    const card = (name: string) => (
      <PostCardHost back={back} fullname={`t3_${name}`} id={name}>
        <article>
          {back}
          <p>Card {name}</p>
          <PostMenu fullname={`t3_${name}`} id={name} mine permalink="/r/u_fern/x" removal={null} />
          <a href={`#${name}`}>Title {name}</a>
        </article>
      </PostCardHost>
    )
    return render(
      <ul>
        <li>{card(id)}</li>
        <li>
          <PostCardHost fullname={`t3_${id}next`} id={`${id}next`}>
            <a href="#next">Next post</a>
          </PostCardHost>
        </li>
      </ul>,
    )
  }
  const confirm = () => screen.getByRole('button', { hidden: true, name: 'Delete' })
  const rows = (id: string) =>
    [...document.querySelectorAll(`[id="post-menu-${id}"] li`)].map((li) => li.textContent)

  beforeEach(() => deleteThing.mockReset())

  it('is the last row on your own post, in place of Report', () => {
    mine('d1')
    expect(rows('d1')).toEqual([
      'Follow post',
      'Hide',
      'Copy as Markdown',
      'Open on Reddit',
      'Delete post',
    ])
  })

  it("is not offered on someone else's post", () => {
    show()
    expect(screen.queryByText('Delete post')).toBeNull()
  })

  it('asks first', async () => {
    mine('d2')
    await press('Delete post')
    const panel = document.getElementById('delete-post-d2')!
    expect(panel.hasAttribute('data-open')).toBe(true)
    expect(panel.textContent).toContain('Delete this post?')
    expect(panel.textContent).toContain("This can't be undone.")
    expect(deleteThing).not.toHaveBeenCalled()
  })

  it('takes the post out of the list and moves focus to the next one', async () => {
    deleteThing.mockResolvedValue(ok)
    mine('d3')
    await act(async () => fireEvent.click(confirm()))
    expect(Object.fromEntries(deleteThing.mock.calls[0]![0])).toEqual({ thing: 't3_d3' })
    expect(screen.queryByText('Card d3')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Next post' }))
  })

  it('stays gone where the same post is drawn again, as in a feed gone back to', async () => {
    deleteThing.mockResolvedValue(ok)
    mine('d4')
    await act(async () => fireEvent.click(confirm()))
    cleanup()
    mine('d4')
    expect(screen.queryByText('Card d4')).toBeNull()
  })

  it('goes back through the back link on the post page', async () => {
    deleteThing.mockResolvedValue(ok)
    const goBack = vi.fn((event: MouseEvent) => event.preventDefault())
    mine(
      'd5',
      <nav aria-label="Breadcrumb">
        <a href="#back" onClick={(event) => goBack(event.nativeEvent)}>
          Back
        </a>
      </nav>,
    )
    await act(async () => fireEvent.click(confirm()))
    expect(goBack).toHaveBeenCalledOnce()
    expect(screen.queryByText('Card d5')).toBeNull()
  })

  it('keeps the post and says why when the delete fails', async () => {
    deleteThing.mockResolvedValue(failure)
    mine('d6')
    await press('Delete post')
    await act(async () => fireEvent.click(confirm()))
    expect(screen.getByText('Card d6')).toBeTruthy()
    expect(document.querySelector('#delete-post-d6 [role="alert"]')?.textContent).toBe(
      'Reddit said no.',
    )
  })
})
