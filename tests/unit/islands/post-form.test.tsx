// @vitest-environment happy-dom
import Link from 'next/link'
import { Activity } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { PostFormState } from '@/lib/post-form'

const createPost = vi.fn<(state: PostFormState, data: FormData) => Promise<PostFormState>>()
vi.mock('@/app/actions/submit', () => ({ createPost }))
let pathname = '/home'
vi.mock('next/navigation', () => ({
  unstable_rethrow: vi.fn(),
  usePathname: () => pathname,
}))

const { holdsUnsentText } = await import('@/lib/browser/unsent-text')
const { PostForm } = await import('@/components/islands/post-form')
const { CreatePostLink } = await import('@/components/islands/create-post-link')

afterEach(() => {
  cleanup()
  createPost.mockReset()
  sessionStorage.clear()
  vi.unstubAllGlobals()
})

const picker = <Link href="/r/aww/submit">r/aww</Link>
const title = () => screen.getByRole('textbox', { name: /^Title/ }) as HTMLTextAreaElement
const submit = () => fireEvent.submit(screen.getByRole('form', { name: 'Create post' }))
const values = { sr: 'pics', title: 'Kept', url: '', text: 'Body', nsfw: false, spoiler: false }

describe('the create-post form', () => {
  it('posts once however often it is pressed, then loads the new post', async () => {
    const replace = vi.fn()
    vi.stubGlobal('location', { replace })
    let finish: (state: PostFormState) => void = () => {}
    createPost.mockImplementation(() => new Promise((resolve) => (finish = resolve)))
    render(<PostForm picker={picker} reader="me" sr="pics" />)
    fireEvent.change(title(), { target: { value: 'Hello' } })
    await act(async () => {
      submit()
      submit()
    })
    expect(createPost).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Posting…' })).toBeTruthy()
    await act(async () => finish({ ok: true, href: '/r/pics/comments/a1' }))
    expect(replace).toHaveBeenCalledWith('/r/pics/comments/a1')
    await act(async () => submit())
    expect(createPost).toHaveBeenCalledOnce()
  })

  it('shows the refusal at its field, focused, with what was typed still there', async () => {
    createPost.mockResolvedValue({
      ok: false,
      error: { code: 'REDDIT', message: 'Title needs a tag.' },
      field: 'title',
      values,
    })
    render(<PostForm picker={picker} reader="me" sr="pics" />)
    fireEvent.change(title(), { target: { value: 'Kept' } })
    await act(async () => submit())
    expect(screen.getByText('Title needs a tag.')).toBeTruthy()
    expect(document.activeElement).toBe(title())
    expect(title().value).toBe('Kept')
  })

  it('keeps the text when the server cannot be reached', async () => {
    createPost.mockRejectedValue(new Error('offline'))
    render(<PostForm picker={picker} reader="me" sr="pics" />)
    fireEvent.change(title(), { target: { value: 'Kept' } })
    await act(async () => submit())
    expect(screen.getByRole('alert').textContent).toContain("Couldn't reach the server")
    expect(title().value).toBe('Kept')
  })

  it.each([
    [
      'a refusal',
      () =>
        createPost.mockResolvedValue({
          ok: false,
          error: { code: 'REDDIT', message: 'No.' },
          field: null,
          values,
        }),
    ],
    ['a rejected action', () => createPost.mockRejectedValue(new Error('offline'))],
  ])('still counts as unsent text after %s', async (_, refuse) => {
    refuse()
    render(<PostForm picker={picker} reader="me" sr="pics" />)
    const body = screen.getByRole('textbox', { name: /^Body text/ }) as HTMLTextAreaElement
    fireEvent.change(title(), { target: { value: 'Kept' } })
    fireEvent.change(body, { target: { value: 'Body' } })
    await act(async () => submit())
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(holdsUnsentText()).toBe(true)
    expect([title().value, body.value]).toEqual(['Kept', 'Body'])
  })

  it("fills the same reader's next form with a carried draft, and nobody else's", () => {
    const carry = () => {
      const first = render(<PostForm picker={picker} reader="a" sr="pics" />)
      fireEvent.change(title(), { target: { value: 'Mine' } })
      fireEvent.click(screen.getByRole('link', { name: 'r/aww' }))
      first.unmount()
    }
    carry()
    const same = render(<PostForm picker={picker} reader="a" sr="aww" />)
    expect(title().value).toBe('Mine')
    same.unmount()
    carry()
    render(<PostForm picker={picker} reader="b" sr="aww" />)
    expect(title().value).toBe('')
    expect(sessionStorage.getItem('post-draft')).toBeNull()
  })

  it("carries what was typed to another community's form", () => {
    const first = render(<PostForm picker={picker} reader="me" sr="pics" />)
    fireEvent.change(title(), { target: { value: 'Carried' } })
    fireEvent.click(screen.getByRole('link', { name: 'r/aww' }))
    first.unmount()
    render(<PostForm picker={picker} reader="me" sr="aww" />)
    expect(title().value).toBe('Carried')
  })

  it('starts over once a post left as processing has been navigated away from', async () => {
    createPost.mockResolvedValue({ ok: true, processing: true, href: '/user/me?tab=submitted' })
    const form = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <PostForm picker={picker} reader="me" sr="pics" />
      </Activity>
    )
    const view = render(form('visible'))
    fireEvent.change(title(), { target: { value: 'First' } })
    await act(async () => submit())
    expect(screen.getByText('Your post is being processed')).toBeTruthy()
    await act(async () => view.rerender(form('hidden')))
    await act(async () => view.rerender(form('visible')))
    expect(screen.queryByText('Your post is being processed')).toBeNull()
    expect(title().value).toBe('')
    createPost.mockClear()
    await act(async () => submit())
    expect(createPost).toHaveBeenCalledOnce()
  })

  it('takes a newer draft over the one a kept form had, and keeps its own without one', async () => {
    const pages = (shown: 'pics' | 'aww') => (
      <>
        <Activity mode={shown === 'pics' ? 'visible' : 'hidden'}>
          <PostForm picker={<Link href="/r/aww/submit">to aww</Link>} reader="me" sr="pics" />
        </Activity>
        <Activity mode={shown === 'aww' ? 'visible' : 'hidden'}>
          <PostForm picker={<Link href="/r/pics/submit">to pics</Link>} reader="me" sr="aww" />
        </Activity>
      </>
    )
    const view = render(pages('pics'))
    const show = (name: 'pics' | 'aww') => act(async () => view.rerender(pages(name)))
    fireEvent.change(title(), { target: { value: 'Old' } })
    fireEvent.click(screen.getByRole('link', { name: 'to aww' }))
    await show('aww')
    fireEvent.change(title(), { target: { value: 'New' } })
    fireEvent.click(screen.getByRole('link', { name: 'to pics' }))
    await show('pics')
    expect(title().value).toBe('New')
    // Left without a picker link: nothing is carried, so each keeps what it has.
    await show('aww')
    await show('pics')
    expect(title().value).toBe('New')
  })

  it('keeps a draft left in a community when an empty form is carried to it', async () => {
    const pages = (shown: 'pics' | 'aww') => (
      <>
        <Activity mode={shown === 'pics' ? 'visible' : 'hidden'}>
          <PostForm picker={<Link href="/r/aww/submit">to aww</Link>} reader="me" sr="pics" />
        </Activity>
        <Activity mode={shown === 'aww' ? 'visible' : 'hidden'}>
          <PostForm picker={<Link href="/r/pics/submit">to pics</Link>} reader="me" sr="aww" />
        </Activity>
      </>
    )
    const view = render(pages('pics'))
    const show = (name: 'pics' | 'aww') => act(async () => view.rerender(pages(name)))
    fireEvent.change(title(), { target: { value: 'Left here' } })
    await show('aww')
    fireEvent.click(screen.getByRole('link', { name: 'to pics' }))
    await show('pics')
    expect(title().value).toBe('Left here')
  })

  it("keeps the newer words after a press on its own community's link", async () => {
    const form = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <PostForm picker={<Link href="/r/pics/submit">to pics</Link>} reader="me" sr="pics" />
      </Activity>
    )
    const view = render(form('visible'))
    fireEvent.change(title(), { target: { value: 'Old' } })
    fireEvent.click(screen.getByRole('link', { name: 'to pics' }))
    fireEvent.change(title(), { target: { value: 'Newer' } })
    await act(async () => view.rerender(form('hidden')))
    await act(async () => view.rerender(form('visible')))
    expect(title().value).toBe('Newer')
  })

  it('has no field for what the community does not take', () => {
    render(
      <PostForm body="none" links={false} picker={picker} reader="me" spoilers={false} sr="pics" />,
    )
    expect(screen.queryByRole('textbox', { name: /Body text/ })).toBeNull()
    expect(screen.queryByRole('textbox', { name: /Link URL/ })).toBeNull()
    expect(screen.queryByRole('checkbox', { name: /Spoiler/ })).toBeNull()
  })
})

describe('the Create link', () => {
  it.each([
    ['/home', '/submit'],
    ['/r/popular', '/submit'],
    ['/r/pics+aww', '/submit'],
    ['/user/spez', '/submit'],
    ['/r/nfl', '/r/nfl/submit'],
    ['/r/nfl/comments/abc/title', '/r/nfl/submit'],
    ['/r/nfl/submit', '/r/nfl/submit'],
  ])('goes from %s to %s', (from, to) => {
    pathname = from
    render(<CreatePostLink />)
    expect(screen.getByRole('link', { name: 'Create post' }).getAttribute('href')).toBe(to)
  })
})
