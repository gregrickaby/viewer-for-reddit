// @vitest-environment happy-dom
import type { ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'

import { PostCard } from '@/components/design/post/post-card'
import { mapPostCard, type MapPostCardOptions } from '@/components/feed/map-post-card'
import { PictureViewer } from '@/components/islands/picture-viewer'
import { RedditHtml } from '@/components/reddit-html'
import { PostBodyText } from '@/components/thread/post-body'
import { sanitizeRedditHtml } from '@/lib/reddit/sanitize'
import type { PostView, SafeHtml } from '@/lib/view-models'
import { imageSet, postView } from '@/tests/helpers/views'

const NOW = 1_700_000_000_000 + 3 * 3600_000
const options: MapPostCardOptions = { blurNsfw: false, now: NOW }

const PHOTO = 'https://i.redd.it/photo.jpg'
const UPLOAD = 'https://i.redd.it/upload.jpg'

let back: MockInstance<typeof window.history.back>

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      disconnect() {}
      observe() {}
      unobserve() {}
    },
  )
  vi.stubGlobal('matchMedia', () => ({
    addEventListener() {},
    matches: false,
    removeEventListener() {},
  }))
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
    this.querySelector<HTMLElement>('button, [href], [tabindex]')?.focus()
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
  HTMLElement.prototype.scrollBy = vi.fn()
  back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
})

afterEach(() => {
  act(() => {
    for (const dialog of document.querySelectorAll('dialog')) dialog.removeAttribute('open')
  })
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

function photoPost(overrides: Partial<PostView> = {}): PostView {
  return postView({ media: { type: 'image', image: imageSet({ src: PHOTO }) }, ...overrides })
}

function galleryPost(): PostView {
  return postView({
    media: {
      type: 'gallery',
      items: [1, 2, 3].map((n) => ({
        media: { type: 'image' as const, image: imageSet({ src: `https://i.redd.it/${n}.jpg` }) },
        caption: null,
        outboundUrl: null,
      })),
    },
  })
}

function withViewer(content: ReactNode) {
  return render(
    <>
      {content}
      <PictureViewer />
    </>,
  )
}

function card(post: PostView, extra: Partial<MapPostCardOptions> = {}) {
  return <PostCard {...mapPostCard(post, { ...options, ...extra })} />
}

function sanitized(markup: string): SafeHtml {
  const clean = sanitizeRedditHtml(markup, { inlineMedia: { metadata: {}, fitLoops: 400 } })
  if (!clean) throw new Error('the sanitizer returned nothing')
  return clean
}

function pictureHtml(): SafeHtml {
  return sanitized(`<p>Look <a href="${UPLOAD}">${UPLOAD}</a></p>`)
}

function openDialog(): HTMLDialogElement | null {
  return [...document.querySelectorAll('dialog')].find((dialog) => dialog.open) ?? null
}

function expectOpen(): HTMLDialogElement {
  const dialog = openDialog()
  expect(dialog).not.toBeNull()
  return dialog as HTMLDialogElement
}

function pictureSources(): string[] {
  return [...document.querySelectorAll('dialog img')].flatMap((img) => {
    const src = img.getAttribute('src')
    return src ? [src] : []
  })
}

function linkAround(alt: string): HTMLAnchorElement {
  const link = screen.getByAltText(alt).closest('a')
  expect(link).not.toBeNull()
  return link as HTMLAnchorElement
}

function closeLikeBrowser(dialog: HTMLDialogElement) {
  act(() => {
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
    dialog.removeAttribute('open')
    dialog.dispatchEvent(new Event('close'))
  })
}

describe('PictureViewer', () => {
  it('keeps a feed photo inside a link to the post', () => {
    withViewer(card(photoPost()))
    expect(linkAround('A post').getAttribute('href')).toBe('/r/pics/comments/abc/a_post')
  })

  it('opens a clicked feed photo in a dialog and stops the navigation', () => {
    withViewer(card(photoPost()))
    const proceeded = fireEvent.click(screen.getByAltText('A post'))

    const dialog = expectOpen()
    const picture = within(dialog).getByRole('img', { name: 'A post' })
    expect(picture.getAttribute('src')).toContain('photo.jpg')
    expect(proceeded).toBe(false)
  })

  it('opens on the second picture of a gallery and steps with the button and arrow keys', () => {
    withViewer(card(galleryPost()))
    fireEvent.click(screen.getByRole('link', { name: 'A post, image 2 of 3' }))

    const dialog = expectOpen()
    expect(within(dialog).getByRole('img', { name: 'A post, image 2 of 3' })).toBeTruthy()

    fireEvent.click(within(dialog).getByRole('button', { name: /next/i }))
    expect(within(dialog).getByRole('img', { name: 'A post, image 3 of 3' })).toBeTruthy()

    fireEvent.keyDown(dialog, { key: 'ArrowLeft' })
    expect(within(dialog).getByRole('img', { name: 'A post, image 2 of 3' })).toBeTruthy()

    fireEvent.keyDown(dialog, { key: 'ArrowRight' })
    expect(within(dialog).getByRole('img', { name: 'A post, image 3 of 3' })).toBeTruthy()
  })

  it('closes with the close button and returns focus to the picture link', async () => {
    withViewer(card(photoPost()))
    const link = linkAround('A post')
    link.focus()
    fireEvent.click(screen.getByAltText('A post'))

    const dialog = expectOpen()
    expect(document.activeElement).not.toBe(link)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close lightbox' }))

    await waitFor(() => expect(openDialog()).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(link))
  })

  it('adds one history entry named #lightbox and closes on browser Back', async () => {
    withViewer(card(photoPost()))
    const before = window.location.href
    const length = window.history.length
    fireEvent.click(screen.getByAltText('A post'))

    expectOpen()
    expect(window.location.href.endsWith('#lightbox')).toBe(true)
    expect(window.history.length).toBe(length + 1)

    act(() => {
      window.history.replaceState(null, '', before)
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await waitFor(() => expect(openDialog()).toBeNull())
    expect(back).not.toHaveBeenCalled()
  })

  it('closes on Escape and removes its history entry with history.back()', async () => {
    withViewer(card(photoPost()))
    fireEvent.click(screen.getByAltText('A post'))

    closeLikeBrowser(expectOpen())

    await waitFor(() => expect(openDialog()).toBeNull())
    await waitFor(() => expect(back).toHaveBeenCalledTimes(1))
  })

  it('ignores a click with Ctrl, Meta or Shift held', async () => {
    withViewer(<RedditHtml html={pictureHtml()} />)
    const picture = screen.getByRole('link', { name: 'Picture in the text' })

    fireEvent.click(picture)
    closeLikeBrowser(expectOpen())
    await waitFor(() => expect(openDialog()).toBeNull())

    for (const modifier of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }]) {
      const proceeded = fireEvent.click(picture, modifier)
      expect(openDialog()).toBeNull()
      expect(proceeded).toBe(true)
    }
  })

  it('opens a picture in a comment and returns focus to its link on close', async () => {
    withViewer(<RedditHtml html={pictureHtml()} />)
    const link = screen.getByRole('link', { name: 'Picture in the text' })
    link.focus()
    fireEvent.click(link)

    const dialog = expectOpen()
    expect(within(dialog).getByRole('img', { name: 'Picture in the text' })).toBeTruthy()
    expect(document.activeElement).not.toBe(link)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close lightbox' }))

    await waitFor(() => expect(openDialog()).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(link))
  })

  it('opens a picture in the post page text', () => {
    const post = postView({ body: pictureHtml() })
    const props = mapPostCard(post, options)
    withViewer(
      <PostCard
        {...props}
        author={{ href: '/user/spez', name: 'spez' }}
        body={<PostBodyText html={pictureHtml()} reveal={null} />}
        layout="post"
      />,
    )
    fireEvent.click(screen.getByRole('link', { name: 'Picture in the text' }))

    expect(within(expectOpen()).getByRole('img', { name: 'Picture in the text' })).toBeTruthy()
  })

  it('has no full-size picture in a dialog before opening or after closing', async () => {
    withViewer(<RedditHtml html={pictureHtml()} />)
    expect(pictureSources()).toEqual([])

    fireEvent.click(screen.getByRole('link', { name: 'Picture in the text' }))
    const dialog = expectOpen()
    expect(
      within(dialog).getByRole('img', { name: 'Picture in the text' }).getAttribute('src'),
    ).toContain('upload.jpg')

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close lightbox' }))
    await waitFor(() => expect(pictureSources()).toEqual([]))
  })

  it.each([
    { cover: 'NSFW content', flags: { nsfw: true, spoiler: false } },
    { cover: 'spoiler', flags: { nsfw: false, spoiler: true } },
  ])('opens a $cover covered picture only after the cover is revealed', ({ cover, flags }) => {
    withViewer(card(photoPost({ flags: { ...postView().flags, ...flags } }), { blurNsfw: true }))
    const picture = screen.getByAltText('A post')

    fireEvent.click(picture)
    expect(openDialog()).toBeNull()

    const gate = picture.closest('details')
    expect(gate).not.toBeNull()
    fireEvent.click(screen.getByText(`View ${cover}`))
    act(() => {
      ;(gate as HTMLDetailsElement).open = true
      gate?.dispatchEvent(new Event('toggle'))
    })

    fireEvent.click(picture)
    expect(within(expectOpen()).getByRole('img', { name: 'A post' })).toBeTruthy()
  })
})
