// @vitest-environment happy-dom
import Link from 'next/link'
import { Activity } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { PostFormState } from '@/lib/post-form'

const createPost = vi.fn<(state: PostFormState, data: FormData) => Promise<PostFormState>>()
const prepareUpload = vi.fn(async () => ({ ok: true, data: undefined }))
vi.mock('@/app/actions/submit', () => ({ createPost, prepareUpload }))
vi.mock('next/navigation', () => ({ unstable_rethrow: vi.fn(), usePathname: () => '/submit' }))

const { PostForm } = await import('@/components/islands/post-form')

/** Uploads that succeed at once. */
class Request extends EventTarget {
  static count = 0
  upload = new EventTarget()
  responseText = ''
  open() {}
  setRequestHeader() {}
  abort() {}
  send() {
    this.responseText = JSON.stringify({ ok: true, data: { asset: `ref${(Request.count += 1)}` } })
    queueMicrotask(() => this.dispatchEvent(new Event('load')))
  }
}

beforeEach(() => {
  Request.count = 0
  vi.stubGlobal('XMLHttpRequest', Request)
})
afterEach(() => {
  cleanup()
  createPost.mockReset()
  sessionStorage.clear()
  vi.unstubAllGlobals()
})

const files = { images: true, videos: true, galleries: true }
const picker = <Link href="/r/aww/submit">r/aww</Link>
const tab = (name: string) => screen.getByRole('tab', { name })
const title = () => screen.getByRole('textbox', { name: /^Title/ }) as HTMLTextAreaElement
const submit = () => fireEvent.submit(screen.getByRole('form', { name: 'Create post' }))
const image = (name: string) => new File(['x'], name, { type: 'image/png' })
const choose = async (...chosen: File[]) => {
  await act(async () => {
    fireEvent.change(screen.getByLabelText('Add images or video', { selector: 'input' }), {
      target: { files: chosen },
    })
  })
  await act(async () => {})
}
const sent = () => createPost.mock.calls[0]![1]
const values = { sr: 'pics', title: 'T', url: '', text: '', nsfw: false, spoiler: false }

describe('the tabs', () => {
  it('show one field at a time, keep what was typed, and move with the arrow keys', () => {
    render(<PostForm files={files} picker={picker} reader="me" sr="pics" />)
    fireEvent.change(screen.getByRole('textbox', { name: /Body text/ }), {
      target: { value: 'Words' },
    })
    expect(screen.queryByRole('textbox', { name: /Link URL/ })).toBeNull()
    fireEvent.keyDown(tab('Text'), { key: 'ArrowRight' })
    expect(tab('Images & Video').getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(tab('Images & Video'), { key: 'End' })
    expect(screen.getByRole('textbox', { name: /Link URL/ })).toHaveProperty('required', true)
    fireEvent.keyDown(tab('Link'), { key: 'ArrowRight' })
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: /Body text/ }).value).toBe(
      'Words',
    )
    fireEvent.keyDown(tab('Text'), { key: 'a' })
    expect(tab('Text').getAttribute('aria-selected')).toBe('true')
  })

  it('leave out what the community does not take', () => {
    render(
      <PostForm
        body="none"
        files={{ images: false, videos: false, galleries: false }}
        picker={picker}
        reader="me"
        sr="pics"
      />,
    )
    expect(screen.queryByRole('tab')).toBeNull()
    cleanup()
    render(
      <PostForm body="none" files={files} links={false} picker={picker} reader="me" sr="pics" />,
    )
    expect(screen.getAllByRole('tab').map((each) => each.textContent)).toEqual(['Images & Video'])
  })

  it('are not there before script runs, where every field shows', () => {
    const html = renderToStaticMarkup(
      <PostForm files={files} picker={picker} reader="me" sr="pics" />,
    )
    expect(html).not.toContain('role="tab"')
    expect(html).toContain('name="url"')
    expect(html).toContain('name="text"')
  })
})

describe('posting files', () => {
  it('sends the references and captions in the order shown', async () => {
    createPost.mockResolvedValue({ ok: true, href: '/user/me?tab=submitted', processing: true })
    render(<PostForm files={files} picker={picker} reader="me" sr="pics" />)
    fireEvent.click(tab('Images & Video'))
    fireEvent.change(title(), { target: { value: 'T' } })
    await choose(image('a.png'), image('b.png'))
    fireEvent.change(screen.getByRole('textbox', { name: 'Caption for image 1' }), {
      target: { value: 'First' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Move a.png down' }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Move a.png down' }))
    await act(async () => submit())
    expect(sent().get('kind')).toBe('media')
    expect(sent().getAll('asset')).toEqual(['ref2', 'ref1'])
    expect(sent().getAll('caption')).toEqual(['', 'First'])
    expect(screen.getByText('Your post is being processed')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'See your posts' }).getAttribute('href')).toBe(
      '/user/me?tab=submitted',
    )
  })

  it('does not send with nothing chosen', async () => {
    render(<PostForm files={files} picker={picker} reader="me" sr="pics" />)
    fireEvent.click(tab('Images & Video'))
    await act(async () => submit())
    expect(screen.getByRole('alert').textContent).toBe('Add an image or a video.')
    expect(createPost).not.toHaveBeenCalled()
  })

  it('takes a drop and a paste, and keeps the files over a move to another community', async () => {
    const first = render(<PostForm files={files} picker={picker} reader="me" sr="pics" />)
    fireEvent.click(tab('Images & Video'))
    const drop = screen.getByText(/Drag, drop or paste/).parentElement!
    const dataTransfer = { files: [image('dropped.png')], types: ['Files'] }
    fireEvent.dragEnter(drop, { dataTransfer })
    expect(drop.dataset.over).toBe('true')
    fireEvent.dragLeave(drop)
    expect(drop.dataset.over).toBeUndefined()
    await act(async () => fireEvent.drop(drop, { dataTransfer }))
    await act(async () =>
      fireEvent.paste(document.body, { clipboardData: { files: [image('pasted.png')] } }),
    )
    fireEvent.click(screen.getByRole('link', { name: 'r/aww' }))
    first.unmount()
    render(<PostForm files={files} picker={picker} reader="me" sr="aww" />)
    expect(tab('Images & Video').getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('img', { name: 'dropped.png' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'pasted.png' })).toBeTruthy()
  })

  it('removes a file', async () => {
    render(<PostForm files={files} picker={picker} reader="me" sr="pics" />)
    fireEvent.click(tab('Images & Video'))
    await choose(image('a.png'))
    fireEvent.click(screen.getByRole('button', { name: 'Remove a.png' }))
    expect(screen.queryByRole('img', { name: 'a.png' })).toBeNull()
  })
})

describe('flair', () => {
  const flair = {
    status: 'ready' as const,
    required: true,
    choices: [
      { id: 'f1', text: 'News', editable: false },
      { id: 'f2', text: 'Custom', editable: true },
    ],
  }

  it('is asked for before a post goes to a community that requires it', async () => {
    createPost.mockResolvedValue({
      ok: false,
      error: { code: 'REDDIT', message: 'No.' },
      field: 'flair',
      values: { ...values, flairId: 'f2', flairText: 'Mine' },
    })
    render(<PostForm flair={flair} picker={picker} reader="me" sr="pics" />)
    await act(async () => submit())
    expect(screen.getByRole('alert').textContent).toContain('requires post flair')
    expect(createPost).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('radio', { name: 'Custom', hidden: true }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Flair text', hidden: true }), {
      target: { value: 'Mine' },
    })
    await act(async () => submit())
    expect(sent().get('flairId')).toBe('f2')
    expect(sent().get('flairText')).toBe('Mine')
    expect(screen.getByRole('alert').textContent).toBe('No.')
  })

  it('has no words to send for a flair that does not allow them', () => {
    render(<PostForm flair={{ ...flair, required: false }} picker={picker} reader="me" sr="pics" />)
    fireEvent.click(screen.getByRole('radio', { name: 'News', hidden: true }))
    expect(screen.queryByRole('textbox', { name: 'Flair text', hidden: true })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'No flair', hidden: true }))
    expect(screen.getByRole('button', { name: 'Add flair' })).toBeTruthy()
  })

  it.each([
    ['sign-in', /sign in again/i],
    ['unavailable', /Couldn't load/],
  ] as const)('explains %s', (status, words) => {
    const { container } = render(
      <PostForm
        flair={{ status, required: true, choices: [] }}
        picker={picker}
        reader="me"
        sr="pics"
      />,
    )
    expect(container.textContent).toMatch(words)
    if (status === 'sign-in') {
      expect(
        screen.getByRole('link', { name: 'Sign in again', hidden: true }).getAttribute('href'),
      ).toBe('/api/auth/login?next=%2Fr%2Fpics%2Fsubmit')
    }
  })
})

describe('a kept form', () => {
  it('shows the files carried back to it', async () => {
    const pages = (shown: 'pics' | 'aww') => (
      <>
        <Activity mode={shown === 'pics' ? 'visible' : 'hidden'}>
          <PostForm
            files={files}
            picker={<Link href="/r/aww/submit">to aww</Link>}
            reader="me"
            sr="pics"
          />
        </Activity>
        <Activity mode={shown === 'aww' ? 'visible' : 'hidden'}>
          <PostForm
            files={files}
            picker={<Link href="/r/pics/submit">to pics</Link>}
            reader="me"
            sr="aww"
          />
        </Activity>
      </>
    )
    const view = render(pages('pics'))
    const show = (name: 'pics' | 'aww') => act(async () => view.rerender(pages(name)))
    fireEvent.click(screen.getByRole('link', { name: 'to aww' }))
    await show('aww')
    fireEvent.click(tab('Images & Video'))
    // Both forms are in the page, the hidden one first.
    const inputs = screen.getAllByLabelText('Add images or video', { selector: 'input' })
    await act(async () => {
      fireEvent.change(inputs.at(-1)!, { target: { files: [image('new.png')] } })
    })
    fireEvent.click(screen.getByRole('link', { name: 'to pics' }))
    await show('pics')
    expect(tab('Images & Video').getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('button', { name: 'Remove new.png' })).toBeTruthy()
  })

  it('lets a bad link on the hidden Link tab through', () => {
    render(<PostForm files={files} picker={picker} reader="me" sr="pics" />)
    fireEvent.change(title(), { target: { value: 'T' } })
    fireEvent.click(tab('Link'))
    fireEvent.change(screen.getByRole('textbox', { name: /Link URL/ }), {
      target: { value: 'example.com' },
    })
    const form = screen.getByRole<HTMLFormElement>('form', { name: 'Create post' })
    expect(form.checkValidity()).toBe(false)
    fireEvent.click(tab('Text'))
    expect(form.checkValidity()).toBe(true)
    fireEvent.click(tab('Link'))
    expect(screen.getByRole('textbox', { name: /Link URL/ })).toHaveProperty('value', 'example.com')
  })

  it('does not post on Enter in a gallery caption', async () => {
    render(<PostForm files={files} picker={picker} reader="me" sr="pics" />)
    fireEvent.click(tab('Images & Video'))
    await choose(image('a.png'), image('b.png'))
    const caption = screen.getByRole('textbox', { name: 'Caption for image 1' })
    expect(fireEvent.keyDown(caption, { key: 'Enter' })).toBe(false)
    expect(fireEvent.keyDown(caption, { key: 'a' })).toBe(true)
  })

  it('closes the flair panel on Enter in its words, without posting', () => {
    const hide = vi.fn()
    render(
      <PostForm
        flair={{
          status: 'ready',
          required: false,
          choices: [{ id: 'a', text: 'Fan', editable: true }],
        }}
        picker={picker}
        reader="me"
        sr="pics"
      />,
    )
    fireEvent.click(screen.getByRole('radio', { name: 'Fan', hidden: true }))
    const words = screen.getByRole('textbox', { name: 'Flair text', hidden: true })
    Object.assign(words.closest('[popover]')!, { hidePopover: hide })
    expect(fireEvent.keyDown(words, { key: 'Enter' })).toBe(false)
    expect(hide).toHaveBeenCalled()
  })
})

describe('the flair radios', () => {
  const choices = [{ id: 'a', text: 'Fan', editable: false }]

  it('close the panel on Enter, keep the choice and do not post', () => {
    const hide = vi.fn()
    render(
      <PostForm
        flair={{ status: 'ready', required: false, choices }}
        picker={picker}
        reader="me"
        sr="pics"
      />,
    )
    const radio = screen.getByRole<HTMLInputElement>('radio', { name: 'Fan', hidden: true })
    fireEvent.click(radio)
    Object.assign(radio.closest('[popover]')!, { hidePopover: hide })
    expect(fireEvent.keyDown(radio, { key: ' ' })).toBe(true)
    expect(fireEvent.keyDown(radio, { key: 'ArrowDown' })).toBe(true)
    expect(hide).not.toHaveBeenCalled()
    expect(fireEvent.keyDown(radio, { key: 'Enter' })).toBe(false)
    expect(hide).toHaveBeenCalledOnce()
    expect(radio.checked).toBe(true)
    const done = screen.getByRole('button', { name: 'Done', hidden: true })
    expect(fireEvent.keyDown(done, { key: 'Enter' })).toBe(true)
  })
})

describe('two kept forms', () => {
  type Community = 'pics' | 'aww'

  function kept(allowed = files) {
    const pages = (shown: Community) => (
      <>
        <Activity mode={shown === 'pics' ? 'visible' : 'hidden'}>
          <PostForm
            files={allowed}
            picker={
              <>
                <Link href="/r/aww/submit">to aww</Link>
                <Link href="/r/pics/submit">stay on pics</Link>
              </>
            }
            reader="me"
            sr="pics"
          />
        </Activity>
        <Activity mode={shown === 'aww' ? 'visible' : 'hidden'}>
          <PostForm
            files={allowed}
            picker={<Link href="/r/pics/submit">to pics</Link>}
            reader="me"
            sr="aww"
          />
        </Activity>
      </>
    )
    const view = render(pages('pics'))
    return (name: Community) => act(async () => view.rerender(pages(name)))
  }

  /** Chooses in the form on screen. */
  async function pick(shown: Community, ...chosen: File[]) {
    fireEvent.click(tab('Images & Video'))
    const inputs = screen.getAllByLabelText('Add images or video', { selector: 'input' })
    await act(async () => {
      fireEvent.change(inputs[shown === 'pics' ? 0 : inputs.length - 1]!, {
        target: { files: chosen },
      })
    })
    await act(async () => {})
  }

  const follow = (name: string, init?: object) =>
    fireEvent.click(screen.getByRole('link', { name }), init)
  const has = (name: string) => screen.queryAllByRole('button', { name: `Remove ${name}` }).length

  it("adds the carried files to a form's own, each once", async () => {
    const show = kept()
    const same = image('same.png')
    await show('aww')
    await pick('aww', image('a.png'), same)
    await show('pics')
    await pick('pics', image('b.png'), same)
    follow('to aww')
    await show('aww')
    expect([has('a.png'), has('b.png'), has('same.png')]).toEqual([1, 1, 1])
    follow('to pics')
    await show('pics')
    expect([has('a.png'), has('b.png'), has('same.png')]).toEqual([1, 1, 1])
  })

  it("keeps a form's own files, and says why, when both sets break a limit", async () => {
    const show = kept({ ...files, galleries: false })
    await show('aww')
    await pick('aww', image('a.png'))
    await show('pics')
    await pick('pics', image('b.png'))
    follow('to aww')
    await show('aww')
    expect([has('a.png'), has('b.png')]).toEqual([1, 0])
    expect(screen.getAllByText('b.png: only one image is allowed here.').length).toBeGreaterThan(0)
    follow('to pics')
    await show('pics')
    expect([has('a.png'), has('b.png')]).toEqual([0, 1])
  })

  it.each([
    ['its own community', 'stay on pics', {}],
    ['another with a modifier', 'to aww', { metaKey: true }],
    ['another with Shift', 'to aww', { shiftKey: true }],
  ])('carries nothing on a press on %s', async (_, link, init) => {
    const show = kept()
    await show('aww')
    fireEvent.change(title(), { target: { value: 'On aww' } })
    await show('pics')
    fireEvent.change(title(), { target: { value: 'On pics' } })
    follow(link, init)
    await show('aww')
    expect(title().value).toBe('On aww')
  })

  it('clears only the files it sent when a post left behind turns out to be processing', async () => {
    let finish: (state: PostFormState) => void = () => {}
    createPost.mockImplementation(() => new Promise((resolve) => (finish = resolve)))
    const show = kept()
    fireEvent.change(title(), { target: { value: 'T' } })
    await pick('pics', image('a.png'))
    await act(async () => submit())
    follow('to aww')
    await show('aww')
    await pick('aww', image('b.png'))
    await act(async () => finish({ ok: true, processing: true, href: '/user/me?tab=submitted' }))
    fireEvent.change(title(), { target: { value: 'Next' } })
    follow('to pics')
    await show('pics')
    expect(screen.getByText('Your post is being processed')).toBeTruthy()
    // The words carried here wait for a form that is drawn.
    expect(sessionStorage.getItem('post-draft')).toContain('Next')
    await show('aww')
    expect([has('a.png'), has('b.png')]).toEqual([0, 1])
    expect(title().value).toBe('Next')
  })
})
