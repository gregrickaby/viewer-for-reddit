// @vitest-environment happy-dom
import Link from 'next/link'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'
import { postView } from '@/tests/helpers/views'

type Result = ActionResult<unknown>
const waiting: ((result: Result) => void)[] = []
const pending = () =>
  vi.fn<(formData: FormData) => Promise<Result>>(() => new Promise((r) => waiting.push(r)))

const setSubscription = pending()
const vote = pending()
const setSaved = pending()
const setHidden = pending()
const saveUserFlair = pending()
vi.mock('@/app/actions/subscriptions', () => ({ setSubscription }))
vi.mock('@/app/actions/things', () => ({
  vote,
  setSaved,
  setHidden,
  setFollowed: vi.fn(),
  report: vi.fn(),
  copyMarkdown: vi.fn(),
}))
vi.mock('@/app/actions/comments', () => ({ deleteThing: vi.fn() }))
vi.mock('@/app/actions/user-flair', () => ({
  loadUserFlair: vi.fn(async () => ({ ok: true, data: { status: 'ready', choices: [] } })),
  saveUserFlair,
}))
vi.mock('@/lib/browser/toasts', () => ({ toast: vi.fn() }))

const { LeaveButton } = await import('@/components/islands/leave-button')
const { FilterBox } = await import('@/components/design/search/filter-box')
const { PostCardHost } = await import('@/components/islands/post-card-host')
const { slotsOf } = await import('@/components/feed/home-posts')
const { UserFlairControl } = await import('@/components/islands/user-flair')
const { hasWritesInFlight } = await import('@/components/islands/writes-in-flight')

const settle = (result: Result) => act(async () => waiting.shift()!(result))

beforeEach(() => {
  waiting.length = 0
  // happy-dom has no popover API.
  HTMLElement.prototype.showPopover = vi.fn()
  HTMLElement.prototype.hidePopover = vi.fn()
})
afterEach(async () => {
  while (waiting.length > 0) await settle({ ok: true, data: {} })
  cleanup()
})

describe('leaving a community', () => {
  const leave = async () => {
    render(
      <>
        <input aria-label="Search" type="search" />
        <section aria-label="Communities">
          <ul>
            <li>
              <Link href="/r/pics">r/pics</Link>
              <LeaveButton kind="community" name="pics" />
            </li>
            <li>
              <Link href="/r/c">r/c</Link>
            </li>
          </ul>
        </section>
      </>,
    )
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'Leave', hidden: true })),
    )
  }

  it('keeps focus in the box the reader moved to before the answer came', async () => {
    await leave()
    const search = screen.getByRole('searchbox', { name: 'Search' })
    search.focus()
    await settle({ ok: true, data: { subscribed: false } })
    expect(document.activeElement).toBe(search)
  })

  it("moves focus to the next row's link when focus is left on the page body", async () => {
    await leave()
    ;(document.activeElement as HTMLElement | null)?.blur()
    expect(document.activeElement).toBe(document.body)
    await settle({ ok: true, data: { subscribed: false } })
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'r/c' }))
  })
})

describe('a filter box that submits to the server', () => {
  it('empties when the filter is cleared, after the reader has typed in it', () => {
    const box = (value: string) => (
      <FilterBox clearHref="/subreddits" label="Filter" placeholder="Filter" value={value} />
    )
    const field = () => screen.getByRole<HTMLInputElement>('searchbox', { name: 'Filter' })
    const view = render(box('foo'))
    fireEvent.change(field(), { target: { value: 'foob' } })
    expect(field().value).toBe('foob')
    view.rerender(box(''))
    expect(field().value).toBe('')
  })
})

describe('a post card the server draws again', () => {
  const card = (saved: boolean) => {
    const slots = slotsOf(postView({ likes: 0, score: 100, saved }))
    return (
      <PostCardHost fullname="t3_abc" id="abc">
        <article>
          {slots.vote}
          {slots.save}
          {slots.more}
        </article>
      </PostCardHost>
    )
  }
  const upvote = () => screen.getByRole('button', { name: /^Upvote/ })
  const save = () => screen.getByRole('button', { name: /^Saved?$/ })
  const confirmSave = async () => {
    await act(async () => fireEvent.click(save()))
    await settle({ ok: true, data: { saved: true } })
    expect(save().textContent).toBe('Saved')
  }

  it('shows Save when the post was unsaved elsewhere', async () => {
    const view = render(card(false))
    await confirmSave()
    await act(async () => view.rerender(card(false)))
    expect(save().textContent).toBe('Save')
  })

  it('shows no vote when it was cleared elsewhere and the score is the same number', async () => {
    const view = render(card(false))
    await act(async () => fireEvent.click(upvote()))
    await settle({ ok: true, data: { likes: 1 } })
    expect(upvote().getAttribute('aria-pressed')).toBe('true')
    await act(async () => view.rerender(card(false)))
    expect(upvote().getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByText('100')).toBeTruthy()
  })

  it('keeps Saved through Hide and Undo while the server has sent nothing new', async () => {
    render(card(false))
    await confirmSave()
    await act(async () => fireEvent.click(screen.getByText('Hide')))
    expect(screen.queryByRole('button', { name: /^Saved?$/ })).toBeNull()
    await settle({ ok: true, data: {} })
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Undo' })))
    await settle({ ok: true, data: {} })
    expect(save().textContent).toBe('Saved')
  })
})

describe('saving user flair', () => {
  it('counts as a write in flight and marks the form busy while it is sent', async () => {
    render(
      <UserFlairControl
        avatar={null}
        editable
        flair={null}
        name="ferns"
        templateId={null}
        username="reader_one"
      />,
    )
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Edit user flair' })))
    const clear = () => screen.getByRole('button', { name: 'Clear Flair', hidden: true })
    const form = () => clear().closest('form')!
    await act(async () => fireEvent.click(clear()))
    expect(saveUserFlair).toHaveBeenCalledOnce()
    expect.soft(hasWritesInFlight(), 'write in flight').toBe(true)
    expect.soft(form().getAttribute('aria-busy'), 'aria-busy').toBe('true')
    await settle({ ok: true, data: undefined })
    expect(hasWritesInFlight()).toBe(false)
    expect(form().getAttribute('aria-busy')).not.toBe('true')
  })
})
