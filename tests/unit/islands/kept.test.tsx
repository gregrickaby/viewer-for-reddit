import { Activity, type ReactNode } from 'react'
// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const vote = vi.fn()
const setSaved = vi.fn()
const setHidden = vi.fn()
const setFollowed = vi.fn()
vi.mock('@/app/actions/things', () => ({
  vote,
  setSaved,
  setHidden,
  setFollowed,
  report: vi.fn(),
  copyMarkdown: vi.fn(),
}))
const loadPulled = vi.fn()
vi.mock('@/app/actions/pull', () => ({ loadPulled }))

const { forgetKept, keep, Rendered } = await import('@/components/islands/kept')
const { PostCardHost } = await import('@/components/islands/post-card-host')
const { PostMenu } = await import('@/components/islands/post-menu')
const { Pulled } = await import('@/components/islands/pulled')
const { Vote } = await import('@/components/islands/vote')
const { pullRead } = await import('@/lib/browser/pull-refresh')

beforeEach(() => {
  forgetKept()
  vote.mockReset().mockResolvedValue({ ok: true, data: { likes: 1 } })
  setSaved.mockReset()
  setHidden.mockReset().mockResolvedValue({ ok: true, data: {} })
  setFollowed.mockReset().mockResolvedValue({ ok: true, data: {} })
  loadPulled.mockReset()
  HTMLElement.prototype.showPopover = vi.fn()
  HTMLElement.prototype.hidePopover = vi.fn()
})
afterEach(cleanup)

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))

async function press(element: Element) {
  await act(async () => {
    fireEvent.click(element)
  })
  await settle()
}

async function arrive(ui: ReactNode) {
  cleanup()
  render(ui)
  await settle()
}

const upvote = () => screen.getByRole('button', { name: /^Upvote/ })

function card(id: string, { back }: { back?: ReactNode } = {}) {
  return (
    <PostCardHost back={back} fullname={`t3_${id}`} id={id}>
      <article>
        <p>Card {id}</p>
        <PostMenu fullname={`t3_${id}`} id={id} permalink="/r/u_fern/x" removal={null} />
      </article>
    </PostCardHost>
  )
}

const voted = (score: number) => (
  <PostCardHost fullname="t3_abc" id="abc">
    <Vote fullname="t3_abc" hideScore={false} likes={0} score={score} />
  </PostCardHost>
)

describe('a vote on a post that two pages have', () => {
  it("moves each page's own score", async () => {
    const home = voted(10)
    const community = voted(14)
    render(home)
    render(community)
    cleanup()
    render(home)
    await press(upvote())

    await arrive(community)
    expect(screen.getByText('15')).toBeTruthy()
    expect(upvote().getAttribute('aria-pressed')).toBe('true')
  })

  it('gives way to a server render made after it, outside a card host too', async () => {
    keep('vote', 't1_c1', 1)
    const comment = (
      <Pulled request={{ type: 'active' }}>
        <Vote fullname="t1_c1" hideScore={false} likes={0} place="comment" score={20} />
      </Pulled>
    )
    render(comment)
    expect(screen.getByText('20')).toBeTruthy()
    expect(upvote().getAttribute('aria-pressed')).toBe('false')
  })

  it('is applied over a server render made before it', async () => {
    const comment = (
      <Pulled request={{ type: 'active' }}>
        <Vote fullname="t1_c2" hideScore={false} likes={0} place="comment" score={20} />
      </Pulled>
    )
    render(comment)
    await press(upvote())

    await arrive(comment)
    expect(screen.getByText('21')).toBeTruthy()
  })
})

describe('a hidden post', () => {
  it('is listed again once Undo was pressed, on the other page too', async () => {
    const home = card('undone')
    const community = <div>{card('undone')}</div>
    render(community)
    await arrive(home)
    await press(screen.getByText('Hide'))
    await press(screen.getByRole('button', { name: 'Undo' }))

    await arrive(community)
    expect(screen.getByText('Card undone')).toBeTruthy()
    await arrive(home)
    expect(screen.getByText('Card undone')).toBeTruthy()
  })

  it('stays as "Post hidden" until the reader leaves, then its row collapses', async () => {
    const page = card('away')
    const tree = (mode: 'visible' | 'hidden') => <Activity mode={mode}>{page}</Activity>
    const view = render(tree('visible'))
    await press(screen.getByText('Hide'))
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy()

    view.rerender(tree('hidden'))
    view.rerender(tree('visible'))
    await settle()
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
    expect(view.container.querySelector('[data-post-deleted]')).toBeTruthy()
  })

  it('is left out of another page that was already visited', async () => {
    const home = card('both')
    const community = card('both')
    render(community)
    await arrive(home)
    await press(screen.getByText('Hide'))

    await arrive(community)
    expect(screen.queryByText('Card both')).toBeNull()
  })

  it('shows again from a server render made after it', async () => {
    keep('hidden', 't3_fresh', true)
    render(card('fresh'))
    expect(screen.getByText('Card fresh')).toBeTruthy()
  })

  it('shows on its own post page when the reader comes back', async () => {
    const page = card('page', { back: <a href="#back">Back</a> })
    render(page)
    await press(screen.getByText('Hide'))

    await arrive(page)
    expect(screen.getByText('Card page')).toBeTruthy()
    // Reddit already has it hidden, so hiding it again asks nothing.
    await press(screen.getByText('Hide'))
    expect(setHidden).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy()
  })
})

describe('Undo after a newer server render', () => {
  const page = () => card('new', { back: <a href="#back">Back</a> })

  it('still asks Reddit to unhide', async () => {
    const view = render(page())
    await press(screen.getByText('Hide'))

    view.rerender(page())
    await press(screen.getByRole('button', { name: 'Undo' }))
    expect(setHidden).toHaveBeenCalledTimes(2)
    expect(setHidden.mock.calls[1]![0].get('hidden')).toBe('false')
    expect(screen.getByText('Card new')).toBeTruthy()
  })

  it('lets Hide ask again for a post unhidden elsewhere', async () => {
    const first = page()
    const view = render(first)
    await press(screen.getByText('Hide'))
    cleanup()
    const again = render(first)
    await settle()

    again.rerender(page())
    await press(screen.getByText('Hide'))
    expect(setHidden).toHaveBeenCalledTimes(2)
    expect(setHidden.mock.calls[1]![0].get('hidden')).toBe('true')
    view.unmount()
  })
})

describe('a change made while a pull is on its way', () => {
  const pulled = (children: ReactNode) => <Pulled request={{ type: 'active' }}>{children}</Pulled>

  /** Starts a pull and returns how to answer it and draw what it read. */
  async function pull() {
    let answer!: (value: unknown) => void
    loadPulled.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const reading = pullRead(false)!()
    await settle()
    return async (node: ReactNode) => {
      await act(async () => {
        answer({ ok: true, data: node })
        ;(await reading).apply()
      })
    }
  }

  it('stays on a card inside a host', async () => {
    render(pulled(<div>{voted(10)}</div>))
    const answer = await pull()
    await press(upvote())

    await answer(
      <div>
        {voted(10)}
        <p>Read</p>
      </div>,
    )
    expect(screen.getByText('Read')).toBeTruthy()
    expect(screen.getByText('11')).toBeTruthy()
    expect(upvote().getAttribute('aria-pressed')).toBe('true')
  })

  it('gives way to an appended page and a server render that come later', async () => {
    const view = render(pulled(<div>{voted(10)}</div>))
    const answer = await pull()
    await press(upvote())
    await answer(<div>{voted(10)}</div>)

    const appended = voted(30)
    view.rerender(
      <>
        {pulled(<div>{voted(20)}</div>)}
        <Rendered from={appended}>{appended}</Rendered>
      </>,
    )
    await settle()
    expect(screen.getByText('20')).toBeTruthy()
    expect(screen.getByText('30')).toBeTruthy()
  })
})

describe('a follow on a post that two pages have', () => {
  it('can be taken back from the other page', async () => {
    const home = card('followed')
    const community = <div>{card('followed')}</div>
    render(community)
    await arrive(home)
    await press(screen.getByText('Follow post'))

    await arrive(community)
    await press(screen.getByText('Following'))
    expect(setFollowed).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Follow post')).toBeTruthy()
  })
})

describe('arriving on the Saved list after a save', () => {
  const query = { sort: 'new', t: 'all', after: 't3_x', before: null, count: 25 } as const
  const request = { type: 'saved', filter: 'links', query } as const
  const list = (title: string) => (
    <Pulled request={request}>
      <h2>{title}</h2>
    </Pulled>
  )

  it('reads the page and filter on screen once, however many changes there were', async () => {
    loadPulled.mockResolvedValue({ ok: true, data: <h2>Read</h2> })
    const old = list('Old')
    render(old)
    keep('saved', 't3_a', true)
    keep('saved', 't3_b', false)
    expect(loadPulled).not.toHaveBeenCalled()

    await arrive(old)
    expect(loadPulled).toHaveBeenCalledExactlyOnceWith(request)
    expect(screen.getByRole('heading').textContent).toBe('Read')
  })

  it.each([
    ['is refused', () => Promise.resolve({ ok: false, error: { code: 'X', message: 'No.' } })],
    ['drops', () => Promise.reject(new Error('offline'))],
  ])('keeps the old list when the read %s, and tries again next time', async (_name, answer) => {
    loadPulled.mockImplementation(answer)
    const old = list('Old')
    render(old)
    keep('saved', 't3_c', true)

    await arrive(old)
    expect(screen.getByRole('heading').textContent).toBe('Old')
    await arrive(old)
    expect(loadPulled).toHaveBeenCalledTimes(2)
  })

  /** A read that stays on its way until the test answers it. */
  function held() {
    let answer!: (value: unknown) => void
    loadPulled.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    return (value: unknown) => act(async () => answer(value))
  }

  const asked = () => act(async () => void (await vi.dynamicImportSettled()))

  async function leaveAndReturn(ui: ReactNode) {
    cleanup()
    render(ui)
    await asked()
  }

  const read = { ok: true, data: <h2>Read</h2> }

  it('draws the read already on its way when the reader leaves and comes back', async () => {
    const answer = held()
    const old = list('Old')
    render(old)
    keep('saved', 't3_f', true)
    await leaveAndReturn(old)
    await leaveAndReturn(old)
    expect(loadPulled).toHaveBeenCalledTimes(1)

    await answer(read)
    await asked()
    expect(screen.getByRole('heading').textContent).toBe('Read')
  })

  it('asks again when something was saved after the read on its way was asked', async () => {
    const first = held()
    const second = held()
    const old = list('Old')
    render(old)
    keep('saved', 't3_g', true)
    await leaveAndReturn(old)
    keep('saved', 't3_h', true)
    await leaveAndReturn(old)
    expect(loadPulled).toHaveBeenCalledTimes(2)

    await second({ ok: true, data: <h2>Newer</h2> })
    await first(read)
    await asked()
    expect(screen.getByRole('heading').textContent).toBe('Newer')
    await leaveAndReturn(old)
    expect(screen.getByRole('heading').textContent).toBe('Newer')
    expect(loadPulled).toHaveBeenCalledTimes(2)
  })

  it('tries again after a read it waited on fails', async () => {
    const answer = held()
    const old = list('Old')
    render(old)
    keep('saved', 't3_i', true)
    await leaveAndReturn(old)
    await leaveAndReturn(old)
    await answer({ ok: false, error: { code: 'X', message: 'No.' } })
    expect(screen.getByRole('heading').textContent).toBe('Old')

    loadPulled.mockResolvedValue(read)
    await leaveAndReturn(old)
    await asked()
    expect(loadPulled).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('heading').textContent).toBe('Read')
  })

  it.each([
    ['saved', 1],
    ['submitted', 0],
  ] as const)("reads your profile's %s tab %i times", async (section, times) => {
    loadPulled.mockResolvedValue(read)
    const old = (
      <Pulled request={{ type: 'profile', username: 'alice', section, query }}>
        <h2>Old</h2>
      </Pulled>
    )
    render(old)
    keep('saved', 't3_j', true)

    await leaveAndReturn(old)
    await asked()
    expect(loadPulled).toHaveBeenCalledTimes(times)
    expect(screen.getByRole('heading').textContent).toBe(times ? 'Read' : 'Old')
  })

  it('reads again after a change made while the read was on its way', async () => {
    let finish!: (value: unknown) => void
    loadPulled.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const old = list('Old')
    render(old)
    keep('saved', 't3_d', true)
    await arrive(old)
    keep('saved', 't3_e', true)
    await act(async () => finish({ ok: true, data: <h2>Read</h2> }))
    loadPulled.mockResolvedValue({ ok: true, data: <h2>Read again</h2> })

    await arrive(old)
    expect(screen.getByRole('heading').textContent).toBe('Read again')
  })
})

describe('what no server render knows better', () => {
  it('keeps a deleted post out, and a follow on, inside a render made later', () => {
    keep('deleted', 't3_dead', true)
    keep('followed', 't3_live', true)
    render(
      <Pulled request={{ type: 'active' }}>
        <div>
          {card('dead')}
          {card('live')}
        </div>
      </Pulled>,
    )
    expect(screen.queryByText('Card dead')).toBeNull()
    expect(screen.getByText('Following')).toBeTruthy()
  })
})
