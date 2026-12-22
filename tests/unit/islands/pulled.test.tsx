import { redirect } from 'next/navigation'
import { Activity, useState, type ReactNode } from 'react'
// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { InPost } from '@/components/islands/post-open'
import { pullRead } from '@/lib/browser/pull-refresh'

const loadPulled = vi.fn()
vi.mock('@/app/actions/pull', () => ({ loadPulled }))

const { Pulled } = await import('@/components/islands/pulled')

afterEach(cleanup)

const request = { type: 'active' } as const

function Section({ title }: { title: string }) {
  const [draft, setDraft] = useState('')
  return (
    <>
      <h2>{title}</h2>
      <input aria-label={title} onChange={(e) => setDraft(e.target.value)} value={draft} />
    </>
  )
}

const section = (title: string) => (
  <Pulled request={request}>
    <Section title={title} />
  </Pulled>
)

const answer = (title: string) => ({ ok: true, data: <Section title={title} /> })

async function pull(inPost = false) {
  const read = await pullRead(inPost)!()
  act(() => read.apply())
  return read
}

const titles = () => screen.queryAllByRole('heading').map((h) => h.textContent)

describe('Pulled', () => {
  it('draws what the pull read, keeping what the reader typed', async () => {
    loadPulled.mockResolvedValue(answer('Pulled'))
    render(section('First'))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'half typed' } })
    await pull()
    expect(loadPulled).toHaveBeenCalledWith(request)
    expect(titles()).toEqual(['Pulled'])
    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('half typed')
  })

  it('lets a later server render win', async () => {
    loadPulled.mockResolvedValue(answer('Pulled'))
    const view = render(section('First'))
    await pull()
    view.rerender(section('After a comment'))
    expect(titles()).toEqual(['After a comment'])
  })

  it('keeps the section and returns why when the read is refused or drops', async () => {
    loadPulled.mockResolvedValue({ ok: false, error: { code: 'X', message: 'Slow down.' } })
    render(section('First'))
    expect((await pull()).error).toBe('Slow down.')
    loadPulled.mockRejectedValue(new Error('offline'))
    expect((await pull()).error).toBe("Couldn't reach the server. Try again.")
    expect(titles()).toEqual(['First'])
  })

  it('lets a redirect, such as signing out, go on without an error of its own', async () => {
    loadPulled.mockImplementation(async () => redirect('/'))
    render(section('First'))
    await expect(pullRead(false)!()).rejects.toThrow('NEXT_REDIRECT')
  })

  it('leaves the page under a post registered once the post is gone', async () => {
    loadPulled.mockResolvedValue(answer('Pulled'))
    const tree = (open: boolean) => (
      <>
        {section('Page')}
        {open ? <InPost value>{section('Over')}</InPost> : null}
      </>
    )
    const view = render(tree(true))
    await pull(true)
    expect(titles()).toEqual(['Page', 'Pulled'])
    view.rerender(tree(false))
    expect(pullRead(true)).toBeNull()
    await pull()
    expect(titles()).toEqual(['Pulled'])
  })

  it('reads nothing on a route that is hidden', () => {
    const tree = (mode: 'visible' | 'hidden') => <Activity mode={mode}>{section('Away')}</Activity>
    const view = render(tree('visible'))
    view.rerender(tree('hidden'))
    expect(pullRead(false)).toBeNull()
    view.rerender(tree('visible'))
    expect(pullRead(false)).not.toBeNull()
  })
})

describe('a post pull over typed text', () => {
  const post = { type: 'thread', id: 'abc', focus: null, search: {} } as const
  const REFUSED = 'Send or clear your comment first.'
  const reply = () => <textarea aria-label="Reply" defaultValue="" />
  const view = (extra?: ReactNode) => (
    <>
      <Pulled request={post}>{reply()}</Pulled>
      {extra}
    </>
  )
  const type = (text: string, label = 'Reply') =>
    fireEvent.change(screen.getByRole('textbox', { name: label }), { target: { value: text } })

  beforeEach(() => loadPulled.mockReset().mockResolvedValue({ ok: true, data: <p>Pulled</p> }))

  it('reads nothing and says why', async () => {
    render(view())
    type('half typed')
    expect((await pull()).error).toBe(REFUSED)
    expect(loadPulled).not.toHaveBeenCalled()
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('half typed')
  })

  it('draws nothing over text typed while the read was on its way', async () => {
    let finish!: (value: unknown) => void
    loadPulled.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    render(view())
    const reading = pullRead(false)!()
    await vi.waitFor(() => expect(loadPulled).toHaveBeenCalled())
    type('started late')
    finish({ ok: true, data: <p>Pulled</p> })
    const read = await reading
    expect(read.error).toBe(REFUSED)
    act(() => read.apply())
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('started late')
  })

  it('pays no mind to text left on a hidden page', async () => {
    const hidden = (mode: 'visible' | 'hidden') =>
      view(
        <Activity mode={mode}>
          <textarea aria-label="Elsewhere" defaultValue="" />
        </Activity>,
      )
    const screenOf = render(hidden('visible'))
    type('left behind', 'Elsewhere')
    screenOf.rerender(hidden('hidden'))
    expect((await pull()).error).toBeNull()
  })

  const filled = (label: string) => <textarea aria-label={label} defaultValue="" />

  it('finds the draft in the post on screen, past a hidden one', async () => {
    const tree = (
      <>
        <Activity mode="hidden">
          <div data-post-stack />
        </Activity>
        <div data-post-stack>
          <InPost value>
            <Pulled request={post}>{filled('Reply')}</Pulled>
          </InPost>
        </div>
      </>
    )
    render(tree)
    type('half typed')
    expect((await pull(true)).error).toBe(REFUSED)
    expect(loadPulled).not.toHaveBeenCalled()
  })

  it('on a full post page looks at the page, not the header', async () => {
    loadPulled.mockResolvedValue({ ok: true, data: reply() })
    render(
      <>
        {filled('Search')}
        <main>
          <Pulled request={post}>{reply()}</Pulled>
        </main>
      </>,
    )
    type('cats', 'Search')
    expect((await pull()).error).toBeNull()
    type('half typed')
    expect((await pull()).error).toBe(REFUSED)
  })

  it('lets a feed be read with text in a search box', async () => {
    render(
      <Pulled request={request}>
        <input aria-label="Search" defaultValue="" />
      </Pulled>,
    )
    type('cats', 'Search')
    expect((await pull()).error).toBeNull()
    expect(loadPulled).toHaveBeenCalled()
  })
})
