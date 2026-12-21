// @vitest-environment happy-dom
/* oxlint-disable nextjs/no-img-element -- a link around a plain picture, as a comment draws it */
import { Activity } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'

const route = vi.hoisted(() => ({ pathname: '/r/pics/comments/abc/a_post' }))
vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }))

const { PictureViewer } = await import('@/components/islands/picture-viewer')
const { PostStack } = await import('@/components/islands/post-stack')

const PHOTO = 'https://i.redd.it/photo.jpg'
const POST = 'https://example.com/r/pics/comments/abc/a_post'

let back: MockInstance<typeof window.history.back>
let go: MockInstance<typeof window.history.go>
let forward: MockInstance<typeof window.history.forward>

/** What the viewer writes into the state of its own history entry. */
const MARK = { pictureViewer: true }

function popTo(state: unknown) {
  act(() => window.dispatchEvent(new PopStateEvent('popstate', { state })))
}

beforeEach(() => {
  route.pathname = '/r/pics/comments/abc/a_post'
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      disconnect() {}
      observe() {}
      unobserve() {}
    },
  )
  vi.stubGlobal(
    'ResizeObserver',
    class {
      disconnect() {}
      observe() {}
    },
  )
  vi.stubGlobal('matchMedia', (query: string) => ({
    addEventListener() {},
    matches: query === '(pointer: coarse)',
    removeEventListener() {},
  }))
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
  Object.defineProperty(HTMLDialogElement.prototype, 'open', {
    configurable: true,
    get(this: HTMLDialogElement) {
      return this.hasAttribute('open')
    },
  })
  HTMLElement.prototype.scrollTo = vi.fn()
  back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
  go = vi.spyOn(window.history, 'go').mockImplementation(() => {})
  forward = vi.spyOn(window.history, 'forward').mockImplementation(() => {})
})

afterEach(() => {
  act(() => {
    for (const dialog of document.querySelectorAll('dialog')) dialog.removeAttribute('open')
  })
  cleanup()
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

function openDialog(): HTMLDialogElement | null {
  return [...document.querySelectorAll('dialog')].find((dialog) => dialog.open) ?? null
}

function expectOpen(): HTMLDialogElement {
  const dialog = openDialog()
  expect(dialog).not.toBeNull()
  return dialog as HTMLDialogElement
}

/** The link a card draws around a photo. */
function Photo({
  src = PHOTO,
  ...rest
}: {
  src?: string
  [attribute: string]: string | undefined
}) {
  return (
    <a data-alt="A post" data-picture="" data-src={src} href={POST} {...rest}>
      photo
    </a>
  )
}

function closeLikeBrowser(dialog: HTMLDialogElement) {
  act(() => {
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
    dialog.removeAttribute('open')
    dialog.dispatchEvent(new Event('close'))
  })
}

describe('PictureViewer clicks', () => {
  it.each([
    ['Alt', { altKey: true }],
    ['the middle button', { button: 1 }],
    ['the right button', { button: 2 }],
  ])('leaves a click with %s to the browser', (_name, init) => {
    render(
      <>
        <Photo />
        <PictureViewer />
      </>,
    )
    const proceeded = fireEvent.click(screen.getByRole('link'), init)
    expect(proceeded).toBe(true)
    expect(openDialog()).toBeNull()
  })

  it('leaves a click that something earlier already handled', () => {
    const handled = (event: Event) => event.preventDefault()
    document.addEventListener('click', handled, true)
    try {
      render(
        <>
          <Photo />
          <PictureViewer />
        </>,
      )
      fireEvent.click(screen.getByRole('link'))
      expect(openDialog()).toBeNull()
    } finally {
      document.removeEventListener('click', handled, true)
    }
  })

  it('ignores a click that is not on a marked link', () => {
    render(
      <>
        <a href={POST}>plain</a>
        <p>text</p>
        <PictureViewer />
      </>,
    )
    expect(fireEvent.click(screen.getByRole('link'))).toBe(true)
    fireEvent.click(screen.getByText('text'))
    fireEvent.click(document)
    expect(openDialog()).toBeNull()
  })

  it.each([
    ['an http file', 'http://i.redd.it/photo.jpg'],
    ['another host with credentials', 'https://user:pass@i.redd.it/photo.jpg'],
    ['a file that is not a URL', 'not a url'],
  ])('follows the link when its picture is %s', (_name, src) => {
    render(
      <>
        <Photo src={src} />
        <PictureViewer />
      </>,
    )
    expect(fireEvent.click(screen.getByRole('link'))).toBe(true)
    expect(openDialog()).toBeNull()
    expect(window.location.hash).toBe('')
  })

  it('follows a link with no picture address of its own to its href', () => {
    render(
      <>
        <a data-picture="" href="mailto:me@example.com">
          no file
        </a>
        <PictureViewer />
      </>,
    )
    expect(fireEvent.click(screen.getByRole('link'))).toBe(true)
    expect(openDialog()).toBeNull()
  })

  it('opens a link whose own address is the picture, named by its image', () => {
    render(
      <>
        <a data-picture="" href={PHOTO}>
          <img alt="Inside" src="https://i.redd.it/small.jpg" />
        </a>
        <PictureViewer />
      </>,
    )
    expect(fireEvent.click(screen.getByRole('link'))).toBe(false)
    const dialog = expectOpen()
    expect(within(dialog).getByRole('img', { name: 'Inside' }).getAttribute('src')).toBe(PHOTO)
    expect(dialog.getAttribute('aria-label')).toBe('Inside')
  })

  it('names a picture by its link when there is no alt text, and falls back to "Picture"', () => {
    render(
      <>
        <a aria-label="From the label" data-picture="" href={PHOTO}>
          one
        </a>
        <a data-picture="" href="https://i.redd.it/two.jpg">
          two
        </a>
        <PictureViewer />
      </>,
    )
    fireEvent.click(screen.getByRole('link', { name: 'From the label' }))
    expect(expectOpen().getAttribute('aria-label')).toBe('From the label')

    closeLikeBrowser(expectOpen())
    act(() => {
      window.history.replaceState(null, '', '/')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    fireEvent.click(screen.getByRole('link', { name: 'two' }))
    expect(expectOpen().getAttribute('aria-label')).toBe('Picture')
  })

  it('opens a gallery on the clicked picture and leaves out pictures it cannot show', () => {
    render(
      <>
        <section aria-label="Trail" data-pictures="">
          <a data-alt="One" data-picture="" data-src="https://i.redd.it/1.jpg" href={POST}>
            one
          </a>
          <a data-alt="Skipped" data-picture="" data-src="http://i.redd.it/2.jpg" href={POST}>
            skipped
          </a>
          <a
            data-alt="Three"
            data-caption="The third"
            data-height="300"
            data-picture=""
            data-src="https://i.redd.it/3.jpg"
            data-width="400"
            href={POST}
          >
            three
          </a>
        </section>
        <PictureViewer />
      </>,
    )
    fireEvent.click(screen.getByRole('link', { name: 'three' }))

    const dialog = expectOpen()
    expect(dialog.getAttribute('aria-label')).toBe('Trail')
    expect(
      within(dialog)
        .getAllByRole('img')
        .map((img) => img.getAttribute('alt')),
    ).toEqual(['One', 'Three'])
    const third = within(dialog).getByRole('img', { name: 'Three' })
    expect(third.getAttribute('width')).toBe('400')
    expect(third.getAttribute('height')).toBe('300')
    expect(within(dialog).getByText('The third')).toBeTruthy()
    expect(HTMLElement.prototype.scrollTo).toHaveBeenLastCalledWith(
      expect.objectContaining({ left: expect.any(Number) }),
    )
  })

  it('gives a picture with a bad size no size at all', () => {
    render(
      <>
        <Photo data-height="-4" data-width="wide" />
        <PictureViewer />
      </>,
    )
    fireEvent.click(screen.getByRole('link'))
    const picture = within(expectOpen()).getByRole('img')
    expect(picture.getAttribute('width')).toBe('0')
    expect(picture.getAttribute('height')).toBe('0')
  })

  it('opens nothing for a link in a gallery that has no usable picture', () => {
    render(
      <>
        <section data-pictures="">
          <Photo src="http://i.redd.it/photo.jpg" />
        </section>
        <PictureViewer />
      </>,
    )
    expect(fireEvent.click(screen.getByRole('link'))).toBe(true)
    expect(openDialog()).toBeNull()
  })

  it('opens on the picture it was given: only it and its neighbors load, and its original shows', () => {
    const links = Array.from({ length: 8 }, (_, n) => (
      <a
        data-alt={`Pic ${n + 1}`}
        data-picture=""
        data-src={`https://i.redd.it/${n}.jpg`}
        href={POST}
        key={n}
      >
        {`pic ${n + 1}`}
      </a>
    ))
    render(
      <>
        <section aria-label="Trail" data-pictures="">
          {links}
        </section>
        <PictureViewer />
      </>,
    )
    fireEvent.click(screen.getByRole('link', { name: 'pic 7' }))
    const dialog = expectOpen()
    expect(within(dialog).getByRole('link', { name: 'Open original' }).getAttribute('href')).toBe(
      'https://i.redd.it/6.jpg',
    )
    expect(within(dialog).queryByAltText('Pic 1')).toBeNull()
    expect(within(dialog).getByAltText('Pic 7')).toBeTruthy()
  })

  it('does not open a second viewer over the first', () => {
    render(
      <>
        <Photo />
        <PictureViewer />
      </>,
    )
    const length = window.history.length
    const link = screen.getByRole('link')
    fireEvent.click(link)
    fireEvent.click(link)
    expect(window.history.length).toBe(length + 1)
  })
})

describe('PictureViewer in text', () => {
  const picture = (
    <a data-picture="" data-src={PHOTO} href={PHOTO} rel="noopener noreferrer" target="_blank">
      <img alt="Shown in the text" src="https://i.redd.it/small.jpg" />
    </a>
  )

  it('opens a picture under a spoiler only once the spoiler is revealed', () => {
    render(
      <>
        <label data-spoiler="">
          <input aria-label="Show spoiler" type="checkbox" />
          <span>{picture}</span>
        </label>
        <PictureViewer />
      </>,
    )
    const link = screen.getByRole('link', { name: 'Shown in the text' })
    fireEvent.click(link)
    expect(openDialog()).toBeNull()

    screen.getByRole<HTMLInputElement>('checkbox', { name: 'Show spoiler' }).checked = true
    fireEvent.click(link)
    expectOpen()
  })

  it('opens pictures added after the page loaded, such as a comment page a Server Action drew', () => {
    const view = render(<PictureViewer />)
    expect(openDialog()).toBeNull()
    const later = document.createElement('div')
    later.innerHTML = `<a data-picture="" data-src="${PHOTO}" href="${PHOTO}"><img alt="Late one" src="${PHOTO}"></a>`
    view.container.append(later)
    fireEvent.click(later.querySelector('img')!)
    expect(within(expectOpen()).getByRole('img', { name: 'Late one' })).toBeTruthy()
  })

  it('leaves a comment open: the tap on its picture, in the header row, does not fold it', () => {
    render(
      <>
        <details open>
          <summary>
            u/someone
            <span>{picture}</span>
          </summary>
        </details>
        <PictureViewer />
      </>,
    )
    const proceeded = fireEvent.click(screen.getByRole('link', { name: 'Shown in the text' }))
    expect(proceeded).toBe(false)
    expectOpen()
    expect(document.querySelector('details')!.open).toBe(true)
  })
})

describe('PictureViewer history', () => {
  it('goes back once for the close button and never again for the popstate that follows', async () => {
    render(
      <>
        <Photo />
        <PictureViewer />
      </>,
    )
    fireEvent.click(screen.getByRole('link'))
    fireEvent.click(within(expectOpen()).getByRole('button', { name: 'Close lightbox' }))
    await waitFor(() => expect(openDialog()).toBeNull())
    expect(back).toHaveBeenCalledTimes(1)

    act(() => {
      window.history.replaceState(null, '', '/')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(back).toHaveBeenCalledTimes(1)
  })

  it('leaves a dead #lightbox entry it lands on, such as going Forward after the close button', () => {
    render(
      <>
        <Photo />
        <PictureViewer />
      </>,
    )
    window.history.replaceState(MARK, '', '/#lightbox')
    popTo(MARK)
    expect(openDialog()).toBeNull()
    expect(back).toHaveBeenCalledTimes(1)
    expect(forward).not.toHaveBeenCalled()
  })

  it('steps nowhere for a #lightbox entry the viewer did not push', () => {
    render(
      <>
        <Photo />
        <PictureViewer />
      </>,
    )
    window.history.replaceState(null, '', '/#lightbox')
    popTo(null)
    expect(back).not.toHaveBeenCalled()
    expect(forward).not.toHaveBeenCalled()
  })

  it('marks the entry it pushes, so only its own entries are stepped off', () => {
    render(
      <>
        <Photo />
        <PictureViewer />
      </>,
    )
    fireEvent.click(screen.getByRole('link'))
    expect(window.history.state).toMatchObject(MARK)
  })

  it('drops a #lightbox the page loaded on, and goes back once when the viewer closes', async () => {
    window.history.replaceState(MARK, '', '/feed?sort=new#lightbox')
    render(
      <>
        <Photo />
        <PictureViewer />
      </>,
    )
    expect(window.location.pathname + window.location.search + window.location.hash).toBe(
      '/feed?sort=new',
    )
    expect(window.history.state).not.toMatchObject(MARK)

    fireEvent.click(screen.getByRole('link'))
    fireEvent.click(within(expectOpen()).getByRole('button', { name: 'Close lightbox' }))
    await waitFor(() => expect(openDialog()).toBeNull())
    expect(back).toHaveBeenCalledTimes(1)
    // The Back it asked for lands on the page as it was, with the hash gone.
    window.history.replaceState(null, '', '/feed?sort=new')
    popTo(null)
    expect(back).toHaveBeenCalledTimes(1)
  })

  describe('with the Navigation API', () => {
    type Entry = (event: { from: { index: number }; navigationType: string }) => void
    let changed: Entry[]
    let current: { canGoForward: boolean; index: number }

    beforeEach(() => {
      changed = []
      current = { canGoForward: true, index: 2 }
      vi.stubGlobal('navigation', {
        addEventListener: (_type: string, listener: Entry) => changed.push(listener),
        removeEventListener: () => {},
        get canGoForward() {
          return current.canGoForward
        },
        currentEntry: {
          get index() {
            return current.index
          },
        },
      })
    })

    function entryChange(from: number, navigationType: string) {
      for (const listener of changed) listener({ from: { index: from }, navigationType })
    }

    /**
     * What Chrome records for one traversal onto the dead entry: the traverse, then Next's
     * `replaceState` on that entry, whose `from` entry has index -1, then the popstate.
     */
    function traverse(from: number) {
      entryChange(from, 'traverse')
      entryChange(-1, 'replace')
      popTo(MARK)
    }

    function mounted() {
      render(
        <>
          <Photo />
          <PictureViewer />
        </>,
      )
      window.history.replaceState(MARK, '', '/#lightbox')
    }

    it('steps on forward when the reader moved forward onto it, with an entry beyond', () => {
      mounted()
      traverse(0)
      expect(forward).toHaveBeenCalledTimes(1)
      expect(back).not.toHaveBeenCalled()
    })

    it('goes back when the reader moved back onto it, even after Next replaced the entry', () => {
      mounted()
      traverse(3)
      expect(back).toHaveBeenCalledTimes(1)
      expect(forward).not.toHaveBeenCalled()
    })

    it('goes back when nothing is ahead', () => {
      mounted()
      current.canGoForward = false
      traverse(0)
      expect(back).toHaveBeenCalledTimes(1)
      expect(forward).not.toHaveBeenCalled()
    })

    it('does not carry one traversal over to the next', () => {
      mounted()
      traverse(0)
      traverse(3)
      expect(forward).toHaveBeenCalledTimes(1)
      expect(back).toHaveBeenCalledTimes(1)
    })

    it('ignores entry changes that are not traversals', () => {
      mounted()
      entryChange(0, 'push')
      popTo(MARK)
      expect(back).toHaveBeenCalledTimes(1)
      expect(forward).not.toHaveBeenCalled()
    })
  })

  it('passes back through the entry a route change left behind', async () => {
    const view = render(
      <>
        <Photo />
        <PictureViewer />
      </>,
    )
    fireEvent.click(screen.getByRole('link'))
    route.pathname = '/r/other'
    view.rerender(
      <>
        <Photo />
        <PictureViewer />
      </>,
    )
    await waitFor(() => expect(openDialog()).toBeNull())
    expect(back).not.toHaveBeenCalled()

    // Back from the new page lands on the dead entry, which steps off it once.
    window.history.replaceState(MARK, '', '/#lightbox')
    popTo(MARK)
    expect(back).toHaveBeenCalledTimes(1)

    // The entry before it is a plain page.
    act(() => {
      window.history.replaceState(null, '', '/')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(back).toHaveBeenCalledTimes(1)
  })

  it('does not open a viewer, or follow the link, while its own Back is still on the way', () => {
    render(
      <>
        <Photo />
        <PictureViewer />
      </>,
    )
    const link = screen.getByRole('link')
    fireEvent.click(link)
    fireEvent.click(within(expectOpen()).getByRole('button', { name: 'Close lightbox' }))
    expect(openDialog()).toBeNull()
    const length = window.history.length

    expect(fireEvent.click(link)).toBe(false)
    expect(openDialog()).toBeNull()
    expect(window.history.length).toBe(length)

    act(() => {
      window.history.replaceState(null, '', '/')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    fireEvent.click(link)
    expectOpen()
  })

  it('does not stay shut when its effects are torn down and run again mid-close', () => {
    const ui = (mode: 'hidden' | 'visible') => (
      <>
        <Photo />
        <Activity mode={mode}>
          <PictureViewer />
        </Activity>
      </>
    )
    const view = render(ui('visible'))
    const link = screen.getByRole('link')
    fireEvent.click(link)
    fireEvent.click(within(expectOpen()).getByRole('button', { name: 'Close lightbox' }))

    view.rerender(ui('hidden'))
    view.rerender(ui('visible'))
    fireEvent.click(link)
    expectOpen()
  })

  it('keeps its own entry when its effects are torn down and run again while it is open', () => {
    const ui = (mode: 'hidden' | 'visible') => (
      <>
        <Photo />
        <Activity mode={mode}>
          <PictureViewer />
        </Activity>
      </>
    )
    const view = render(ui('visible'))
    fireEvent.click(screen.getByRole('link'))
    expectOpen()

    view.rerender(ui('hidden'))
    view.rerender(ui('visible'))
    expect(window.location.hash).toBe('#lightbox')
    expect(window.history.state).toMatchObject(MARK)
  })

  it('stops waiting for its Back when none arrives', () => {
    vi.useFakeTimers()
    try {
      render(
        <>
          <Photo />
          <PictureViewer />
        </>,
      )
      const link = screen.getByRole('link')
      fireEvent.click(link)
      fireEvent.click(within(expectOpen()).getByRole('button', { name: 'Close lightbox' }))
      act(() => {
        vi.advanceTimersByTime(2000)
      })
      fireEvent.click(link)
      expectOpen()
    } finally {
      vi.useRealTimers()
    }
  })

  it('opens nothing when the page loads on #lightbox, then works as usual', async () => {
    window.history.replaceState(null, '', '/#lightbox')
    render(
      <>
        <Photo />
        <PictureViewer />
      </>,
    )
    expect(openDialog()).toBeNull()
    expect(back).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('link'))
    expectOpen()
    act(() => {
      window.history.replaceState(null, '', '/')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await waitFor(() => expect(openDialog()).toBeNull())
    expect(back).not.toHaveBeenCalled()
  })

  it('closes without going back when the reader navigates away', async () => {
    const view = render(
      <>
        <Photo />
        <PictureViewer />
      </>,
    )
    const link = screen.getByRole('link')
    const focus = vi.spyOn(link, 'focus')
    fireEvent.click(link)
    expectOpen()

    route.pathname = '/r/other'
    view.rerender(
      <>
        <Photo />
        <PictureViewer />
      </>,
    )
    await waitFor(() => expect(openDialog()).toBeNull())
    expect(back).not.toHaveBeenCalled()
    expect(focus).not.toHaveBeenCalled()
  })

  it('stays open while the path stays the same', () => {
    const view = render(
      <>
        <Photo />
        <PictureViewer />
      </>,
    )
    fireEvent.click(screen.getByRole('link'))
    view.rerender(
      <>
        <Photo />
        <PictureViewer />
      </>,
    )
    expectOpen()
  })

  it('does not throw when a poll replaced the link that opened it', async () => {
    render(
      <>
        <div id="feed">
          <Photo />
        </div>
        <PictureViewer />
      </>,
    )
    const link = screen.getByRole('link')
    fireEvent.click(link)
    const dialog = expectOpen()
    act(() => link.remove())

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close lightbox' }))
    await waitFor(() => expect(openDialog()).toBeNull())
    expect(back).toHaveBeenCalledTimes(1)
  })
})

describe('PictureViewer over a post', () => {
  function overPost() {
    const ui = () => (
      <>
        <main>
          <PostStack>
            <Photo />
          </PostStack>
          <div id="feed">The feed</div>
        </main>
        <PictureViewer />
      </>
    )
    return render(ui())
  }

  it('closes only the viewer on Back: the post stays open and the stack never steps back', async () => {
    const view = overPost()
    const stack = view.container.querySelector('[data-post-stack]')
    expect(stack).not.toBeNull()
    const before = window.location.href

    fireEvent.click(screen.getByRole('link'))
    expectOpen()
    expect(window.location.href).toBe(`${before}#lightbox`)

    act(() => {
      window.history.replaceState(null, '', before)
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await waitFor(() => expect(openDialog()).toBeNull())

    expect(view.container.querySelector('[data-post-stack]')).toBe(stack)
    expect(screen.getByRole('link', { name: 'photo' })).toBeTruthy()
    expect(go).not.toHaveBeenCalled()
    expect(back).not.toHaveBeenCalled()
  })

  it('leaves the post to a second Back, which the viewer ignores', async () => {
    overPost()
    fireEvent.click(screen.getByRole('link'))
    act(() => {
      window.history.replaceState(null, '', '/')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await waitFor(() => expect(openDialog()).toBeNull())

    route.pathname = '/home'
    act(() => {
      window.history.replaceState(null, '', '/home')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(openDialog()).toBeNull()
    expect(back).not.toHaveBeenCalled()
  })
})
