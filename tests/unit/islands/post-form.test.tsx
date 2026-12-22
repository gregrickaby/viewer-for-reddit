// @vitest-environment happy-dom
import Link from 'next/link'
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
    render(<PostForm picker={picker} sr="pics" />)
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
    render(<PostForm picker={picker} sr="pics" />)
    fireEvent.change(title(), { target: { value: 'Kept' } })
    await act(async () => submit())
    expect(screen.getByText('Title needs a tag.')).toBeTruthy()
    expect(document.activeElement).toBe(title())
    expect(title().value).toBe('Kept')
  })

  it('keeps the text when the server cannot be reached', async () => {
    createPost.mockRejectedValue(new Error('offline'))
    render(<PostForm picker={picker} sr="pics" />)
    fireEvent.change(title(), { target: { value: 'Kept' } })
    await act(async () => submit())
    expect(screen.getByRole('alert').textContent).toContain("Couldn't reach the server")
    expect(title().value).toBe('Kept')
  })

  it("carries what was typed to another community's form", () => {
    const first = render(<PostForm picker={picker} sr="pics" />)
    fireEvent.change(title(), { target: { value: 'Carried' } })
    fireEvent.click(screen.getByRole('link', { name: 'r/aww' }))
    first.unmount()
    render(<PostForm picker={picker} sr="aww" />)
    expect(title().value).toBe('Carried')
  })

  it('has no field for what the community does not take', () => {
    render(<PostForm body="none" links={false} picker={picker} spoilers={false} sr="pics" />)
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
