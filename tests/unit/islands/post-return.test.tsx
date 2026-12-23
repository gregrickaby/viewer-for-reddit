import type { ReactNode } from 'react'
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
