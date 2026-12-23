import { useLayoutEffect, useRef, type ReactNode } from 'react'
// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const setHidden = vi.fn()
const report = vi.fn()
const setSaved = vi.fn()
vi.mock('@/app/actions/things', () => ({
  report,
  setHidden,
  setFollowed: vi.fn(),
  setSaved,
  vote: vi.fn(),
  copyMarkdown: vi.fn(),
}))
const loadPulled = vi.fn()
const loadMoreFeed = vi.fn()
vi.mock('@/app/actions/feed', () => ({ loadMoreFeed }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }))
vi.mock('@/app/actions/pull', () => ({ loadPulled }))

const { InfiniteFeed } = await import('@/components/islands/infinite-feed')
const { forgetKept, keep } = await import('@/components/islands/kept')
const { PostCardHost } = await import('@/components/islands/post-card-host')
const { PostMenu } = await import('@/components/islands/post-menu')
const { InPost, useMarkPostOpen } = await import('@/components/islands/post-open')
const { Pulled } = await import('@/components/islands/pulled')
const { CommentMenu } = await import('@/components/islands/comment-menu')
const { Save } = await import('@/components/islands/save')

beforeEach(() => {
  forgetKept()
  setHidden.mockReset().mockResolvedValue({ ok: true, data: {} })
  report.mockReset().mockResolvedValue({ ok: true, data: {} })
  setSaved.mockReset().mockResolvedValue({ ok: true, data: { saved: false } })
  loadPulled.mockReset().mockResolvedValue({ ok: true, data: <h2>Read again</h2> })
  HTMLElement.prototype.showPopover = vi.fn()
  HTMLElement.prototype.hidePopover = vi.fn()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))

async function press(element: Element) {
  await act(async () => {
    fireEvent.click(element)
  })
  await settle()
}

const card = (
  <PostCardHost fullname="t3_abc" id="abc">
    <article>
      <p>Card abc</p>
      <PostMenu fullname="t3_abc" id="abc" permalink="/r/u_fern/x" removal={null} />
    </article>
  </PostCardHost>
)

/** A post opened over the page, as `PostStack` marks one. */
function Post({ children }: { children: ReactNode }) {
  useMarkPostOpen()
  return <InPost value>{children}</InPost>
}

/** A list that stays mounted while a post is opened over it and closed. */
function over(list: ReactNode, post: ReactNode) {
  const tree = (open: boolean) => (
    <>
      <div data-testid="list">{list}</div>
      {open ? (
        <div data-testid="post">
          <Post>{post}</Post>
        </div>
      ) : null}
    </>
  )
  const view = render(tree(false))
  const show = async (open: boolean) => {
    view.rerender(tree(open))
    await settle()
  }
  return { open: () => show(true), close: () => show(false) }
}

const reportForm = (inside: HTMLElement) => inside.querySelector('[id="report-abc"] form')!

const list = () => within(screen.getByTestId('list'))
const post = () => within(screen.getByTestId('post'))

describe('coming back from a post opened over a list', () => {
  it('leaves out a post hidden there, and not before it closes', async () => {
    const view = over(card, card)
    await view.open()
    await press(post().getByText('Hide'))
    expect(list().getByText('Card abc')).toBeTruthy()

    await view.close()
    expect(list().queryByText('Card abc')).toBeNull()
  })

  it('leaves out a post reported there', async () => {
    const view = over(card, card)
    await view.open()
    // What an accepted report records.
    act(() => keep('hidden', 't3_abc', true))
    expect(list().getByText('Card abc')).toBeTruthy()

    await view.close()
    expect(list().queryByText('Card abc')).toBeNull()
  })

  /** A write Reddit has yet to answer. */
  function held(action: typeof setHidden) {
    let answer!: (value: unknown) => void
    action.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    return () => act(async () => answer({ ok: true, data: {} }))
  }

  it('leaves out a post whose hide Reddit confirms after the post closed', async () => {
    const answer = held(setHidden)
    const view = over(card, card)
    await view.open()
    await press(post().getByText('Hide'))
    await view.close()
    expect(list().getByText('Card abc')).toBeTruthy()

    await answer()
    await settle()
    expect(list().queryByText('Card abc')).toBeNull()
  })

  it('leaves out a post whose report Reddit confirms after the post closed', async () => {
    const answer = held(report)
    const view = over(card, card)
    await view.open()
    await press(post().getByText('Report'))
    await act(async () => {
      fireEvent.submit(reportForm(screen.getByTestId('post')))
    })
    await view.close()
    expect(list().getByText('Card abc')).toBeTruthy()

    await answer()
    await settle()
    expect(list().queryByText('Card abc')).toBeNull()
  })

  it.each(['Hide', 'Report'])("keeps the list's own row after its own %s", async (action) => {
    render(card)
    await press(screen.getByText(action))
    if (action === 'Report') {
      await act(async () => {
        fireEvent.submit(reportForm(document.body))
      })
      await settle()
      expect(report).toHaveBeenCalledOnce()
    }
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy()
  })

  it('keeps a post hidden and brought back there', async () => {
    const view = over(card, card)
    await view.open()
    await press(post().getByText('Hide'))
    await press(post().getByRole('button', { name: 'Undo' }))

    await view.close()
    expect(list().getByText('Card abc')).toBeTruthy()
  })

  it("keeps the list's own Undo row", async () => {
    const view = over(card, null)
    await press(list().getByText('Hide'))

    await view.open()
    await view.close()
    expect(list().getByRole('button', { name: 'Undo' })).toBeTruthy()
  })
})

describe('coming back to a saved list from a post opened over it', () => {
  const query = { sort: 'new', t: 'all', after: null, before: null, count: 0 } as const
  const saved = (
    <>
      <Pulled request={{ type: 'saved', filter: 'links', query }}>
        <h2>Old</h2>
      </Pulled>
      <Pulled request={{ type: 'active' }}>
        <p>Another section</p>
      </Pulled>
    </>
  )

  it('reads the list again, once, after a save changed there', async () => {
    const view = over(saved, null)
    await view.open()
    act(() => keep('saved', 't3_a', false))
    expect(loadPulled).not.toHaveBeenCalled()

    await view.close()
    expect(loadPulled).toHaveBeenCalledExactlyOnceWith({ type: 'saved', filter: 'links', query })
    expect(list().getByRole('heading').textContent).toBe('Read again')

    await view.open()
    await view.close()
    expect(loadPulled).toHaveBeenCalledOnce()
  })

  it('keeps the place in a list with later pages, and reads it on the next arrival', async () => {
    let reach!: () => void
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) {
          reach = () => callback([{ isIntersecting: true }])
        }
        observe() {}
        disconnect() {}
      },
    )
    loadMoreFeed.mockResolvedValue({ ok: true, data: { items: <li>Second page</li>, after: null } })
    const request = { type: 'saved', filter: 'links', query } as const
    const long = (
      <Pulled request={request}>
        <InfiniteFeed
          base="/saved"
          defaultSort="new"
          request={{
            source: { type: 'saved', filter: 'links' },
            sort: 'new',
            t: 'all',
            after: 't3_a',
            count: 25,
          }}
        />
      </Pulled>
    )
    const view = over(long, null)
    await act(async () => reach())
    await settle()
    await view.open()
    act(() => keep('saved', 't3_a', false))
    await view.close()
    expect(loadPulled).not.toHaveBeenCalled()
    expect(list().getByText('Second page')).toBeTruthy()

    cleanup()
    render(long)
    await settle()
    expect(loadPulled).toHaveBeenCalledOnce()
  })

  it('leaves it alone on a press on the list itself, and after a post with no change', async () => {
    const view = over(saved, null)
    await view.open()
    await view.close()
    act(() => keep('saved', 't3_a', false))
    await settle()
    expect(loadPulled).not.toHaveBeenCalled()
  })
})

describe('an unsave in the opened post that Reddit answers after it closed', () => {
  const query = { sort: 'new', t: 'all', after: null, before: null, count: 0 } as const
  // A new element each time: what a read drew is kept for the element it drew over.
  const saved = () => (
    <Pulled request={{ type: 'saved', filter: 'links', query }}>
      <h2>Old</h2>
      <Save fullname="t3_other" saved />
    </Pulled>
  )
  const controls = {
    'post button': <Save fullname="t3_a" saved />,
    'comment menu': (
      <CommentMenu
        editPanelId={null}
        fullname="t1_a"
        gone={false}
        id="a"
        mine={false}
        permalink="/r/a/comments/abc/t/a"
        post="t3_abc"
        postId="abc"
        saved
      />
    ),
  }

  /** Unsaves in the opened post, closes it, and returns how Reddit answers. */
  async function unsaveAndClose(control: ReactNode) {
    let answer!: (value: unknown) => void
    setSaved.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    const view = over(saved(), control)
    await view.open()
    await press(post().getByRole('button', { hidden: true, name: /^(Saved|Remove from saved)$/ }))
    await view.close()
    expect(loadPulled).not.toHaveBeenCalled()
    return {
      ...view,
      answer: async (ok: boolean) => {
        await act(async () =>
          answer(
            ok
              ? { ok: true, data: { saved: false } }
              : { ok: false, error: { code: 'REDDIT', message: 'No.' } },
          ),
        )
        await settle()
      },
    }
  }

  const pressOnList = () => press(list().getByRole('button', { name: /^Saved?$/ }))

  it.each(Object.entries(controls))(
    'rereads the list once, from the %s',
    async (_name, control) => {
      const view = await unsaveAndClose(control)
      await view.answer(true)
      expect(loadPulled).toHaveBeenCalledOnce()
    },
  )

  it('leaves a press on the list after the return alone', async () => {
    const view = await unsaveAndClose(controls['post button'])
    await view.answer(true)
    loadPulled.mockClear()
    // The list was read again, so what is pressed now is on what it drew.
    act(() => keep('saved', 't3_other', false))
    await settle()
    expect(loadPulled).not.toHaveBeenCalled()
  })

  it('rereads nothing for a press on the list once the post closed with nothing waiting', async () => {
    const view = over(saved(), null)
    await view.open()
    await view.close()
    await pressOnList()
    expect(setSaved).toHaveBeenCalledOnce()
    expect(loadPulled).not.toHaveBeenCalled()
  })

  it('rereads nothing after a refused write', async () => {
    const view = await unsaveAndClose(controls['post button'])
    await view.answer(false)
    expect(loadPulled).not.toHaveBeenCalled()
  })

  it('leaves the list alone under another post, until that one closes', async () => {
    const view = await unsaveAndClose(controls['post button'])
    await view.open()
    await view.answer(true)
    expect(loadPulled).not.toHaveBeenCalled()

    await view.close()
    expect(loadPulled).toHaveBeenCalledOnce()
  })
})

describe('focus on the way back to a list that loses the post', () => {
  const row = (id: string, host?: ReactNode) => <li>{host ?? <a href={`#${id}`}>Post {id}</a>}</li>
  const rows = (
    <ul>
      {row(
        'abc',
        <PostCardHost fullname="t3_abc" id="abc">
          <article>
            <a href="#abc">Post abc</a>
          </article>
        </PostCardHost>,
      )}
      {row('next')}
    </ul>
  )

  /** As `PostStack`: focus goes to the post, and back to what opened it as the post closes. */
  function Stack({ children }: { children?: ReactNode }) {
    useMarkPostOpen()
    const content = useRef<HTMLDivElement>(null)
    useLayoutEffect(() => {
      const opener = document.activeElement
      content.current!.focus()
      return () => {
        if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
      }
    }, [])
    return (
      <div ref={content} tabIndex={-1}>
        {children}
      </div>
    )
  }

  function setup() {
    const tree = (open: boolean) => (
      <>
        <button type="button">Elsewhere</button>
        {rows}
        {open ? <Stack /> : null}
      </>
    )
    const view = render(tree(false))
    const show = async (open: boolean) => {
      view.rerender(tree(open))
      await settle()
    }
    screen.getByRole('link', { name: 'Post abc' }).focus()
    return { open: () => show(true), close: () => show(false) }
  }

  const focused = () => document.activeElement?.textContent

  it('moves to the next post', async () => {
    const view = setup()
    await view.open()
    act(() => keep('hidden', 't3_abc', true))
    await view.close()
    expect(screen.queryByText('Post abc')).toBeNull()
    expect(focused()).toBe('Post next')
  })

  it('moves to the next post when Reddit confirms after the post closed', async () => {
    const view = setup()
    await view.open()
    await view.close()
    act(() => keep('hidden', 't3_abc', true))
    await settle()
    expect(focused()).toBe('Post next')
  })

  it('stays where the reader put it', async () => {
    const view = setup()
    await view.open()
    await view.close()
    screen.getByRole('button', { name: 'Elsewhere' }).focus()
    act(() => keep('hidden', 't3_abc', true))
    await settle()
    expect(screen.queryByText('Post abc')).toBeNull()
    expect(focused()).toBe('Elsewhere')
  })
})

describe('a saved list that reads while other things happen', () => {
  const query = { sort: 'new', t: 'all', after: null, before: null, count: 0 } as const
  const request = { type: 'saved', filter: 'links', query } as const

  it('keeps a page appended while the list was being read on return', async () => {
    let reach!: () => void
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) {
          reach = () => callback([{ isIntersecting: true }])
        }
        observe() {}
        disconnect() {}
      },
    )
    loadMoreFeed.mockResolvedValue({ ok: true, data: { items: <li>Second page</li>, after: null } })
    let answer!: (value: unknown) => void
    loadPulled.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    const view = over(
      <Pulled request={request}>
        <InfiniteFeed
          base="/saved"
          defaultSort="new"
          request={{
            source: { type: 'saved', filter: 'links' },
            sort: 'new',
            t: 'all',
            after: 't3_a',
            count: 25,
          }}
        />
      </Pulled>,
      null,
    )
    await view.open()
    act(() => keep('saved', 't3_a', false))
    await view.close()
    expect(loadPulled).toHaveBeenCalledOnce()

    await act(async () => reach())
    await settle()
    await act(async () => answer({ ok: true, data: <h2>Read again</h2> }))
    await settle()
    expect(list().getByText('Second page')).toBeTruthy()
    expect(screen.queryByText('Read again')).toBeNull()
  })

  it('reads once a save still on its way as the reader arrives, and never for later presses', async () => {
    let answer!: (value: unknown) => void
    setSaved.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    const tree = (saved: boolean) => (
      <>
        <Save fullname="t3_home" saved={false} />
        {saved ? (
          <Pulled request={request}>
            <h2>Old</h2>
            <Save fullname="t3_listed" saved />
          </Pulled>
        ) : null}
      </>
    )
    const view = render(tree(false))
    await press(screen.getByRole('button', { name: 'Save' }))
    view.rerender(tree(true))
    await settle()
    expect(loadPulled).not.toHaveBeenCalled()

    loadPulled.mockResolvedValue({ ok: true, data: <h2>Read again</h2> })
    await act(async () => answer({ ok: true, data: { saved: true } }))
    await settle()
    expect(loadPulled).toHaveBeenCalledOnce()

    loadPulled.mockClear()
    act(() => keep('saved', 't3_listed', false))
    await settle()
    expect(loadPulled).not.toHaveBeenCalled()
  })

  it('never reads for a press on the list itself after arriving', async () => {
    render(
      <Pulled request={request}>
        <Save fullname="t3_listed" saved />
      </Pulled>,
    )
    await settle()
    await press(screen.getByRole('button', { name: 'Saved' }))
    expect(setSaved).toHaveBeenCalledOnce()
    expect(loadPulled).not.toHaveBeenCalled()
  })
})

describe('tabs of one route, which swap what the same list is given', () => {
  const query = { sort: 'new', t: 'all', after: null, before: null, count: 0 } as const
  const saved = (filter: 'all' | 'links') => ({ type: 'saved', filter, query }) as const
  const profile = (section: 'saved' | 'submitted') =>
    ({ type: 'profile', username: 'fern', section, query }) as const

  it.each([
    ['Saved', saved('links'), saved('all')],
    ['the profile', profile('saved'), profile('submitted')],
  ])('reads a kept tab of %s again after a save on another', async (_name, stale, other) => {
    const first = <h2>First tab</h2>
    const second = <h2>Second tab</h2>
    const view = render(<Pulled request={stale}>{first}</Pulled>)
    view.rerender(<Pulled request={other}>{second}</Pulled>)
    await settle()
    act(() => keep('saved', 't3_a', true))
    await settle()
    expect(loadPulled).not.toHaveBeenCalled()

    view.rerender(<Pulled request={stale}>{first}</Pulled>)
    await settle()
    expect(loadPulled).toHaveBeenCalledExactlyOnceWith(stale)
    expect(screen.getByRole('heading').textContent).toBe('Read again')
  })

  it('asks nothing over a new server render', async () => {
    const view = render(
      <Pulled request={saved('all')}>
        <h2>Before</h2>
      </Pulled>,
    )
    act(() => keep('saved', 't3_a', true))
    view.rerender(
      <Pulled request={saved('all')}>
        <h2>After a comment</h2>
      </Pulled>,
    )
    await settle()
    expect(loadPulled).not.toHaveBeenCalled()
  })

  it('never draws a read for one tab over another', async () => {
    let answer!: (value: unknown) => void
    loadPulled.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
    const first = <h2>First tab</h2>
    const view = render(<Pulled request={saved('all')}>{first}</Pulled>)
    act(() => keep('saved', 't3_a', true))
    view.rerender(<></>)
    view.rerender(<Pulled request={saved('all')}>{first}</Pulled>)
    await settle()
    view.rerender(
      <Pulled request={saved('links')}>
        <h2>Second tab</h2>
      </Pulled>,
    )
    await act(async () => answer({ ok: true, data: <h2>Late</h2> }))
    await settle()
    expect(screen.getByRole('heading').textContent).toBe('Second tab')
  })
})
