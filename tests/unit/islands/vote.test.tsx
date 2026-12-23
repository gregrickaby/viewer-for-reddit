// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'
import type { Vote } from '@/lib/view-models'

type Result = ActionResult<{ likes: Vote }>
const vote = vi.fn<(formData: FormData) => Promise<Result>>()
vi.mock('@/app/actions/things', () => ({ vote, setSaved: vi.fn() }))
const toast = vi.fn()
vi.mock('@/lib/browser/toasts', () => ({ toast }))

const { Vote } = await import('@/components/islands/vote')
const { forgetKept } = await import('@/components/islands/kept')

const failure = {
  ok: false as const,
  error: { code: 'REDDIT' as const, message: 'This thread is locked.' },
}
const accepted = (likes: Vote): Result => ({ ok: true, data: { likes } })

let settle: (result: Result) => void
beforeEach(() => {
  // These tests share fullnames, and what Reddit confirmed is kept for the life of the tab.
  forgetKept()
  vote.mockImplementation(() => new Promise<Result>((resolve) => (settle = resolve)))
  toast.mockClear()
  vote.mockClear()
})
// An action nobody answered would hold up every later transition in the file.
afterEach(async () => {
  await act(async () => settle?.(accepted(0)))
  cleanup()
})

const renderVote = (props: Partial<Parameters<typeof Vote>[0]> = {}) =>
  render(<Vote fullname="t3_abc" hideScore={false} likes={0} score={10} {...props} />)
const up = () => screen.getByRole('button', { name: /^Upvote/ })
const down = () => screen.getByRole('button', { name: /^Downvote/ })

describe('Vote', () => {
  it('sends the arrow and the vote the page showed, as a form', async () => {
    const { container } = renderVote()
    expect(container.querySelector('form')).toBeTruthy()
    expect(up().getAttribute('type')).toBe('submit')
    await act(async () => fireEvent.click(up()))
    expect(Object.fromEntries(vote.mock.calls[0]![0])).toEqual({
      id: 't3_abc',
      current: '0',
      target: '1',
    })
  })

  it('shows the vote and the count at once and keeps them when Reddit agrees', async () => {
    renderVote()
    await act(async () => fireEvent.click(up()))
    expect(up().getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('11')).toBeTruthy()
    await act(async () => settle(accepted(1)))
    expect(up().getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('11')).toBeTruthy()
    expect(toast).not.toHaveBeenCalled()
  })

  it('switches from up to down and clears by pressing the same arrow again', async () => {
    renderVote({ likes: 1, score: 11 })
    await act(async () => fireEvent.click(down()))
    expect(screen.getByText('9')).toBeTruthy()
    expect(down().getAttribute('aria-pressed')).toBe('true')
    await act(async () => settle(accepted(-1)))

    await act(async () => fireEvent.click(down()))
    expect(Object.fromEntries(vote.mock.calls[1]![0])).toMatchObject({
      current: '-1',
      target: '-1',
    })
    expect(down().getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByText('10')).toBeTruthy()
    await act(async () => settle(accepted(0)))
    expect(screen.getByText('10')).toBeTruthy()
  })

  it('rolls back and explains when Reddit refuses', async () => {
    renderVote()
    await act(async () => fireEvent.click(down()))
    expect(screen.getByText('9')).toBeTruthy()
    await act(async () => settle(failure))
    expect(down().getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByText('10')).toBeTruthy()
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'This thread is locked.' })
  })

  it('rolls back when the action promise rejects', async () => {
    vote.mockImplementation(() => Promise.reject(new TypeError('Failed to fetch')))
    renderVote()
    await act(async () => fireEvent.click(up()))
    expect(up().getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByText('10')).toBeTruthy()
    expect(toast).toHaveBeenCalledWith({
      tone: 'error',
      message: "Couldn't reach the server. Try again.",
    })
  })

  it('sends the vote it shows when pressed twice before the first answer', async () => {
    renderVote()
    await act(async () => fireEvent.click(up()))
    await act(async () => fireEvent.click(up()))
    expect(Object.fromEntries(vote.mock.calls[1]![0])).toMatchObject({ current: '1', target: '1' })
    expect(screen.getByText('10')).toBeTruthy()
  })

  it('keeps a hidden score hidden through a vote', async () => {
    renderVote({ hideScore: true })
    expect(screen.getByText('•')).toBeTruthy()
    expect(up().getAttribute('aria-label')).toBe('Upvote post, score hidden')
    await act(async () => fireEvent.click(up()))
    expect(screen.getByText('•')).toBeTruthy()
    expect(up().getAttribute('aria-label')).toBe('Upvote post, score hidden')
    expect(screen.queryByText('11')).toBeNull()
  })

  it('reads 1K when a vote takes the score from 999 to 1,000', async () => {
    renderVote({ score: 999 })
    expect(screen.getByText('999')).toBeTruthy()
    await act(async () => fireEvent.click(up()))
    expect(screen.getByText('1K')).toBeTruthy()
    expect(up().getAttribute('aria-label')).toBe('Upvote post, score 1,000')
  })

  it('turns both arrows off on an archived post', () => {
    renderVote({ disabled: true })
    expect((up() as HTMLButtonElement).disabled).toBe(true)
    expect((down() as HTMLButtonElement).disabled).toBe(true)
  })

  it('keeps focus on the pressed arrow', async () => {
    renderVote()
    up().focus()
    await act(async () => fireEvent.click(up()))
    expect(document.activeElement).toBe(up())
    await act(async () => settle(accepted(1)))
    expect(document.activeElement).toBe(up())
  })

  it('starts from a vote already cast', () => {
    renderVote({ likes: -1, score: 4 })
    expect(down().getAttribute('aria-pressed')).toBe('true')
    expect(up().getAttribute('aria-pressed')).toBe('false')
  })
})

describe('Vote on a comment', () => {
  it('draws the plain comment control, named for a comment', () => {
    renderVote({ place: 'comment' })
    expect(screen.getByRole('button', { name: /^Upvote comment/ })).toBeTruthy()
  })
})

describe('two presses answered differently', () => {
  it('shows what Reddit has when the first fails and the second clears nothing', async () => {
    const answers: ((result: Result) => void)[] = []
    vote.mockImplementation(() => new Promise<Result>((resolve) => answers.push(resolve)))
    renderVote()
    await act(async () => fireEvent.click(up()))
    await act(async () => fireEvent.click(up()))
    await act(async () => answers[0]!(failure))
    await act(async () => answers[1]!(accepted(0)))
    settle = () => {}
    expect(up().getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByText('10')).toBeTruthy()
  })
})
