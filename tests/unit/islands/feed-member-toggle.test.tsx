// @vitest-environment happy-dom
import Link from 'next/link'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'
import { renderServer } from '@/tests/helpers/render-server'
import { multiView } from '@/tests/helpers/views'

type Result = ActionResult<{ subreddit: string; member: boolean }>
/** One per call, so two saves can be answered in either order. */
let answers: ((value: Result) => void)[] = []
const setMembership = vi.fn<(formData: FormData) => Promise<Result>>(
  () => new Promise<Result>((r) => answers.push(r)),
)
const resolve = (value: Result) => answers.at(-1)!(value)
const toast = vi.fn()
vi.mock('@/lib/browser/toasts', () => ({ toast }))
vi.mock('@/app/actions/multis', () => ({ setMembership }))

const { FeedMemberButton, FeedMemberMenu } = await import('@/components/islands/feed-member-toggle')
const { AddToMultiMenu } = await import('@/components/multi/add-to-multi-menu')

beforeEach(() => {
  setMembership.mockClear()
  toast.mockClear()
  answers = []
})
afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
})

const feeds = (news = false, dev = false) => [
  { name: 'news', label: 'News', member: news },
  { name: 'dev', label: 'Dev', member: dev },
]
const menu = (news?: boolean, dev?: boolean) => (
  <FeedMemberMenu feeds={feeds(news, dev)} label="r/pics" subreddit="pics" />
)
const tick = (name: 'News' | 'Dev') => screen.getByRole('checkbox', { hidden: true, name })
const state = (name: 'News' | 'Dev') => ({
  checked: tick(name).getAttribute('aria-checked'),
  busy: tick(name).getAttribute('aria-busy'),
})
const added = { ok: true, data: { subreddit: 'pics', member: true } } as const
const refused = { ok: false, error: { code: 'REDDIT', message: 'Nope.' } } as const

describe('FeedMemberMenu', () => {
  it('posts one form with a submit button per feed, before and without script', async () => {
    document.body.innerHTML = await renderServer(
      <AddToMultiMenu
        label="r/pics"
        member="pics"
        multis={[
          multiView({ subreddits: ['Pics'] }),
          multiView({ name: 'dev', displayName: 'Dev', subreddits: [] }),
          multiView({ name: 'theirs', displayName: 'Theirs', canEdit: false }),
        ]}
      />,
    )
    const forms = document.body.querySelectorAll('form')
    expect(forms).toHaveLength(1)
    const hidden = forms[0]!.querySelectorAll('input[name="subreddit"]')
    expect(
      [...hidden].map((input) => [input.getAttribute('type'), input.getAttribute('value')]),
    ).toEqual([['hidden', 'pics']])
    const buttons = [...forms[0]!.querySelectorAll('button[type="submit"]')]
    expect(
      buttons.map((button) => [button.getAttribute('name'), button.getAttribute('value')]),
    ).toEqual([
      ['feed', 'news:false'],
      ['feed', 'dev:true'],
    ])
  })

  it('saves two quick ticks on different feeds and shows both ticked', async () => {
    render(menu())
    await act(async () => fireEvent.click(tick('News')))
    await act(async () => fireEvent.click(tick('Dev')))
    expect(setMembership.mock.calls.map(([data]) => Object.fromEntries(data))).toEqual([
      { subreddit: 'pics', feed: 'news:true' },
      { subreddit: 'pics', feed: 'dev:true' },
    ])
    expect(state('News').checked).toBe('true')
    expect(state('Dev').checked).toBe('true')
    await act(async () => answers[1]!(added))
    expect(state('News').checked).toBe('true')
    expect(state('Dev').checked).toBe('true')
    await act(async () => answers[0]!(added))
    expect(state('News')).toEqual({ checked: 'true', busy: null })
    expect(state('Dev')).toEqual({ checked: 'true', busy: null })
    expect(toast.mock.calls.map(([sent]) => sent.message).sort()).toEqual([
      'Added r/pics to Dev',
      'Added r/pics to News',
    ])
  })

  it('flips and marks busy only the pressed tick', async () => {
    render(menu(false, true))
    await act(async () => fireEvent.click(tick('News')))
    expect(state('News')).toEqual({ checked: 'true', busy: 'true' })
    expect(state('Dev')).toEqual({ checked: 'true', busy: null })
    await act(async () => answers[0]!(added))
    expect(state('News')).toEqual({ checked: 'true', busy: null })
  })

  it('flips back only the tick that failed, with the reason', async () => {
    render(menu())
    await act(async () => fireEvent.click(tick('News')))
    await act(async () => fireEvent.click(tick('Dev')))
    await act(async () => answers[0]!(refused))
    await act(async () => answers[1]!(added))
    expect(state('News')).toEqual({ checked: 'false', busy: null })
    expect(state('Dev')).toEqual({ checked: 'true', busy: null })
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'Nope.' })
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Added r/pics to Dev' })
  })

  it('says what was removed', async () => {
    render(menu(true))
    await act(async () => fireEvent.click(tick('News')))
    await act(async () => answers[0]!({ ok: true, data: { subreddit: 'pics', member: false } }))
    expect(state('News').checked).toBe('false')
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Removed r/pics from News' })
  })

  it('keeps the same panel and the focus on the tick through a save and a refresh', async () => {
    const { rerender } = render(menu())
    const panel = screen.getByRole('dialog', { hidden: true })
    const box = tick('News')
    const hide = vi.fn()
    panel.hidePopover = hide
    box.focus()
    await act(async () => fireEvent.click(box))
    await act(async () => answers[0]!(added))
    rerender(menu(true))
    expect(screen.getByRole('dialog', { hidden: true })).toBe(panel)
    expect(tick('News')).toBe(box)
    expect(document.activeElement).toBe(box)
    expect(hide).not.toHaveBeenCalled()
  })

  it('shows a membership changed on the server, keeping what was saved elsewhere', async () => {
    const { rerender } = render(menu(false, false))
    await act(async () => fireEvent.click(tick('Dev')))
    await act(async () => answers[0]!(added))
    rerender(menu(true, false))
    expect(state('News').checked).toBe('true')
    expect(state('Dev').checked).toBe('true')
    rerender(menu(false, true))
    expect(state('News').checked).toBe('false')
    rerender(menu(false, false))
    expect(state('Dev').checked).toBe('false')
  })
})

describe('FeedMemberButton', () => {
  it('confirms a removal, naming a person', async () => {
    render(
      <FeedMemberButton label="News" member memberLabel="u/spez" multi="news" subreddit="u_spez" />,
    )
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'Remove u/spez from News' })),
    )
    expect(screen.getByRole('button').textContent).toBe('Add')
    await act(async () => resolve({ ok: true, data: { subreddit: 'u_spez', member: false } }))
    expect(screen.getByRole('button').textContent).toBe('Add')
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Removed u/spez from News' })
  })

  it('rolls back with the reason on failure', async () => {
    render(<FeedMemberButton label="News" member multi="news" subreddit="pics" />)
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'Remove r/pics from News' })),
    )
    await act(async () => resolve({ ok: false, error: { code: 'REDDIT', message: 'Nope.' } }))
    expect(screen.getByRole('button').textContent).toBe('Remove')
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'Nope.' })
  })
})

describe('focus after a row leaves its list', () => {
  it("moves to the next row's link", async () => {
    render(
      <section>
        <ul>
          <li>
            <Link href="/r/pics">r/pics</Link>
            <FeedMemberButton label="News" member multi="news" subreddit="pics" />
          </li>
          <li>
            <Link href="/r/aww">r/aww</Link>
          </li>
        </ul>
      </section>,
    )
    const button = screen.getByRole('button', { name: 'Remove r/pics from News' })
    button.focus()
    await act(async () => fireEvent.click(button))
    await act(async () => resolve({ ok: true, data: { subreddit: 'pics', member: false } }))
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'r/aww' }))
  })
})
