import type { ReactNode } from 'react'
// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

const vote = vi.fn<(data: FormData) => Promise<ActionResult<{ likes: number }>>>()
const setSaved = vi.fn<(data: FormData) => Promise<ActionResult<{ saved: boolean }>>>()
const setHidden = vi.fn<(data: FormData) => Promise<ActionResult<{ hidden: boolean }>>>()
const setFollowed = vi.fn<(data: FormData) => Promise<ActionResult<{ followed: boolean }>>>()
const report = vi.fn<(data: FormData) => Promise<ActionResult<void>>>()
const deleteThing = vi.fn<(data: FormData) => Promise<ActionResult<void>>>()
vi.mock('@/app/actions/things', () => ({
  vote,
  setSaved,
  setHidden,
  setFollowed,
  report,
  copyMarkdown: vi.fn(),
}))
vi.mock('@/app/actions/comments', () => ({ deleteThing }))

const { PostCardHost } = await import('@/components/islands/post-card-host')
const { PostMenu } = await import('@/components/islands/post-menu')
const { Save } = await import('@/components/islands/save')
const { Vote } = await import('@/components/islands/vote')

const refused = {
  ok: false as const,
  error: { code: 'REDDIT' as const, message: 'Reddit said no.' },
}

beforeEach(() => {
  vote.mockReset().mockResolvedValue({ ok: true, data: { likes: 1 } })
  setSaved.mockReset().mockImplementation(async (data) => ({
    ok: true,
    data: { saved: data.get('saved') === 'true' },
  }))
  setHidden.mockReset().mockResolvedValue({ ok: true, data: { hidden: true } })
  setFollowed.mockReset().mockResolvedValue({ ok: true, data: { followed: true } })
  report.mockReset().mockResolvedValue({ ok: true, data: undefined })
  deleteThing.mockReset().mockResolvedValue({ ok: true, data: undefined })
  // happy-dom has no popover API.
  HTMLElement.prototype.showPopover = function (this: HTMLElement) {
    this.setAttribute('data-open', '')
  }
  HTMLElement.prototype.hidePopover = function (this: HTMLElement) {
    this.removeAttribute('data-open')
    this.dispatchEvent(Object.assign(new Event('toggle'), { newState: 'closed' }))
  }
  const matches = HTMLElement.prototype.matches
  vi.spyOn(HTMLElement.prototype, 'matches').mockImplementation(function (
    this: HTMLElement,
    selector: string,
  ) {
    return selector === ':popover-open'
      ? this.hasAttribute('data-open')
      : matches.call(this, selector)
  } as typeof HTMLElement.prototype.matches)
})
afterEach(cleanup)

// Each test uses its own id: what the browser keeps lives as long as the module does.
function card(id: string, { saved = false, mine = false } = {}) {
  return (
    <PostCardHost fullname={`t3_${id}`} id={id}>
      <article aria-label={id}>
        <p>Card {id}</p>
        <Vote fullname={`t3_${id}`} hideScore={false} likes={0} score={10} />
        <Save fullname={`t3_${id}`} saved={saved} />
        <PostMenu
          fullname={`t3_${id}`}
          id={id}
          mine={mine}
          permalink={`/r/pics/comments/${id}/x`}
          removal={null}
        />
      </article>
    </PostCardHost>
  )
}

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))

async function press(element: Element) {
  await act(async () => {
    fireEvent.click(element)
  })
  await settle()
}

/** Leaves the page, so everything on it is gone, and comes back to the same server render. */
async function leaveAndReturn(ui: ReactNode) {
  cleanup()
  render(ui)
  await settle()
}

const upvote = () => screen.getByRole('button', { name: /^Upvote/ })
const score = () => within(screen.getByRole('group', { name: 'Vote' })).getByText(/^\d+$/)
const button = (name: string) => screen.getByRole('button', { name })

async function deletePost(id: string) {
  const own = screen.getByRole('article', { name: id })
  await press(within(own).getByText('Delete post'))
  await press(document.querySelector(`[id="delete-post-${id}"] button[type="submit"]`)!)
  expect(deleteThing).toHaveBeenCalledOnce()
}

async function reportPost(id: string) {
  await press(screen.getByText('Report'))
  const panel = document.getElementById(`report-${id}`)!
  await press(panel.querySelector('input[type="radio"]')!)
  await press(panel.querySelector('button[type="submit"]')!)
  expect(report).toHaveBeenCalledOnce()
}

describe('coming back to a page after a change', () => {
  it.each([
    ['post', 'keptvote'],
    ['comment', 'keptcomment'],
  ] as const)('still shows a vote on a %s', async (place, id) => {
    const fullname = `${place === 'post' ? 't3' : 't1'}_${id}`
    const control = (
      <Vote fullname={fullname} hideScore={false} likes={0} place={place} score={10} />
    )
    const ui =
      place === 'post' ? (
        <PostCardHost fullname={fullname} id={id}>
          {control}
        </PostCardHost>
      ) : (
        control
      )
    render(ui)
    await press(upvote())
    expect(score().textContent).toBe('11')

    await leaveAndReturn(ui)
    expect(score().textContent).toBe('11')
    expect(upvote().getAttribute('aria-pressed')).toBe('true')
  })

  it('still shows a save', async () => {
    const ui = card('keptsave')
    render(ui)
    await press(button('Save'))

    await leaveAndReturn(ui)
    expect(button('Saved')).toBeTruthy()
  })

  it('still shows an unsave', async () => {
    const ui = card('keptunsave', { saved: true })
    render(ui)
    await press(button('Saved'))

    await leaveAndReturn(ui)
    expect(button('Save')).toBeTruthy()
  })

  it('leaves a hidden post out of the list', async () => {
    const ui = (
      <ul>
        <li>{card('gonehidden')}</li>
        <li>{card('stayshidden')}</li>
      </ul>
    )
    render(ui)
    const first = screen.getByRole('article', { name: 'gonehidden' })
    await press(within(first).getByText('Hide'))
    expect(setHidden).toHaveBeenCalledOnce()

    await leaveAndReturn(ui)
    expect(screen.queryByText('Card gonehidden')).toBeNull()
    expect(screen.getByText('Card stayshidden')).toBeTruthy()
  })

  it('leaves a deleted post out of the list', async () => {
    const ui = (
      <ul>
        <li>{card('gonedeleted', { mine: true })}</li>
        <li>{card('staysdeleted')}</li>
      </ul>
    )
    render(ui)
    await deletePost('gonedeleted')

    await leaveAndReturn(ui)
    expect(screen.queryByText('Card gonedeleted')).toBeNull()
    expect(screen.getByText('Card staysdeleted')).toBeTruthy()
  })

  it('still shows a follow', async () => {
    const ui = card('keptfollow')
    render(ui)
    await press(screen.getByText('Follow post'))

    await leaveAndReturn(ui)
    expect(screen.getByText('Following')).toBeTruthy()
    expect(screen.queryByText('Follow post')).toBeNull()
  })

  it('still shows a report, which hides the post', async () => {
    const ui = card('keptreport')
    render(ui)
    await reportPost('keptreport')

    await leaveAndReturn(ui)
    expect(screen.queryByText('Card keptreport')).toBeNull()
  })
})

describe('coming back after Reddit refused a change', () => {
  it('shows the vote as it was', async () => {
    vote.mockResolvedValue(refused)
    const ui = card('novote')
    render(ui)
    await press(upvote())

    await leaveAndReturn(ui)
    expect(score().textContent).toBe('10')
    expect(upvote().getAttribute('aria-pressed')).toBe('false')
  })

  it('shows the save as it was', async () => {
    setSaved.mockResolvedValue(refused)
    const ui = card('nosave')
    render(ui)
    await press(button('Save'))

    await leaveAndReturn(ui)
    expect(button('Save')).toBeTruthy()
  })

  it('still lists a post that could not be hidden', async () => {
    setHidden.mockResolvedValue(refused)
    const ui = card('nohide')
    render(ui)
    await press(screen.getByText('Hide'))

    await leaveAndReturn(ui)
    expect(screen.getByText('Card nohide')).toBeTruthy()
  })

  it('shows the follow as it was', async () => {
    setFollowed.mockResolvedValue(refused)
    const ui = card('nofollow')
    render(ui)
    await press(screen.getByText('Follow post'))

    await leaveAndReturn(ui)
    expect(screen.getByText('Follow post')).toBeTruthy()
  })

  it('still lists a post whose report failed', async () => {
    report.mockResolvedValue(refused)
    const ui = card('noreport')
    render(ui)
    await reportPost('noreport')

    await leaveAndReturn(ui)
    expect(screen.getByText('Card noreport')).toBeTruthy()
  })

  it('still lists a post that could not be deleted', async () => {
    deleteThing.mockResolvedValue(refused)
    const ui = card('nodelete', { mine: true })
    render(ui)
    await deletePost('nodelete')

    await leaveAndReturn(ui)
    expect(screen.getByText('Card nodelete')).toBeTruthy()
  })
})
