// @vitest-environment happy-dom

import { Activity } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { EmbedPreview, type EmbedPlayer } from '@/components/design/post/embed-preview'

const player: EmbedPlayer = {
  allow: 'autoplay; picture-in-picture',
  sandbox: 'allow-scripts allow-same-origin',
  src: 'about:blank',
  title: 'Sample player',
}

const COVER = 'data:image/gif;base64,R0lGODlhAQABAAAAACw='

interface Change {
  intersectionRatio: number
  isIntersecting: boolean
}
const observers: Array<{
  callback: (changes: Change[]) => void
  disconnect: ReturnType<typeof vi.fn>
}> = []

beforeEach(() => {
  observers.length = 0
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      disconnect = vi.fn()
      constructor(callback: (changes: Change[]) => void) {
        observers.push({ callback, disconnect: this.disconnect })
      }
      observe() {}
    },
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function view() {
  return render(
    <EmbedPreview
      cover={COVER}
      href="https://video.example/watch?v=abc"
      label="A sample clip"
      player={player}
    />,
  )
}

function see(ratio: number) {
  act(() => observers.at(-1)!.callback([{ intersectionRatio: ratio, isIntersecting: ratio > 0 }]))
}

describe('EmbedPreview', () => {
  it('is a link to the original with a named play control and a lazy cover', () => {
    const { container } = view()
    const link = screen.getByRole('link', { name: 'Play video: A sample clip' })
    expect(link.getAttribute('href')).toBe('https://video.example/watch?v=abc')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer nofollow ugc')
    expect(container.querySelector('img')!.getAttribute('loading')).toBe('lazy')
    expect(container.querySelector('iframe')).toBeNull()
  })

  it('draws the play button by default and the YouTube badge only when asked', () => {
    const youtubeBadge = 'svg[viewBox="0 0 68 48"]'
    const first = view()
    expect(first.container.querySelector(youtubeBadge)).toBeNull()
    expect(first.container.querySelector('a svg')).not.toBeNull()
    first.unmount()
    const second = render(
      <EmbedPreview
        badge="youtube"
        cover={COVER}
        href="https://video.example/watch?v=abc"
        label="A sample clip"
        player={player}
      />,
    )
    expect(second.container.querySelector(youtubeBadge)).not.toBeNull()
  })

  it('loads the player on a plain click and moves focus into it', () => {
    const { container } = view()
    fireEvent.click(screen.getByRole('link'))
    const frame = container.querySelector('iframe')!
    expect(frame.getAttribute('src')).toBe(player.src)
    expect(frame.getAttribute('sandbox')).toBe(player.sandbox)
    expect(frame.getAttribute('allow')).toBe(player.allow)
    expect(frame.getAttribute('title')).toBe('Sample player')
    expect(frame.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin')
    expect(frame.hasAttribute('allowfullscreen')).toBe(true)
    expect(document.activeElement).toBe(frame)
  })

  it.each([
    { metaKey: true },
    { ctrlKey: true },
    { shiftKey: true },
    { altKey: true },
    { button: 1 },
  ])('leaves the link alone for %o', (init) => {
    const { container } = view()
    expect(fireEvent.click(screen.getByRole('link'), init)).toBe(true)
    expect(container.querySelector('iframe')).toBeNull()
  })

  it('drops back once seen and then below half visible, and hands focus to the link', () => {
    const { container } = view()
    fireEvent.click(screen.getByRole('link'))
    see(1)
    see(0.6)
    expect(container.querySelector('iframe')).not.toBeNull()
    see(0.2)
    expect(container.querySelector('iframe')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('link'))
  })

  it('drops back when it stops intersecting even if it was never half visible', () => {
    const { container } = view()
    fireEvent.click(screen.getByRole('link'))
    see(0.2)
    expect(container.querySelector('iframe')).not.toBeNull()
    see(0)
    expect(container.querySelector('iframe')).toBeNull()
  })

  it('does not steal focus when the dropped player did not have it', () => {
    const { container } = view()
    fireEvent.click(screen.getByRole('link'))
    act(() => (document.activeElement as HTMLElement).blur())
    see(1)
    see(0)
    expect(container.querySelector('iframe')).toBeNull()
    expect(document.activeElement).not.toBe(screen.getByRole('link'))
  })

  it('stays loaded in fullscreen, where the page reads as scrolled away', () => {
    const { container } = view()
    fireEvent.click(screen.getByRole('link'))
    see(1)
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: document.body,
    })
    try {
      see(0)
      expect(container.querySelector('iframe')).not.toBeNull()
    } finally {
      Reflect.deleteProperty(document, 'fullscreenElement')
    }
    see(0)
    expect(container.querySelector('iframe')).toBeNull()
  })

  it('unloads when its page is hidden and stops watching on unmount', () => {
    const tree = (mode: 'hidden' | 'visible') => (
      <Activity mode={mode}>
        <EmbedPreview cover={null} href="https://v.example/" label="Clip" player={player} />
      </Activity>
    )
    const { container, rerender, unmount } = render(tree('visible'))
    fireEvent.click(screen.getByRole('link'))
    const observer = observers.at(-1)!
    rerender(tree('hidden'))
    expect(observer.disconnect).toHaveBeenCalled()
    rerender(tree('visible'))
    expect(container.querySelector('iframe')).toBeNull()
    unmount()
  })

  it('shapes the box from the aspect ratio and skips the cover when there is none', () => {
    const { container } = render(
      <EmbedPreview
        aspectRatio={9 / 16}
        cover={null}
        href="https://v.example/"
        label="Clip"
        player={player}
      />,
    )
    expect(container.querySelector('img')).toBeNull()
    expect((container.firstElementChild as HTMLElement).style.aspectRatio).toMatch(/^0.5625/)
  })

  it('takes a fixed height for an audio embed and ignores the aspect ratio', () => {
    const { container } = render(
      <EmbedPreview
        aspectRatio={9 / 16}
        cover={null}
        height={152}
        href="https://v.example/"
        label="Song"
        player={player}
      />,
    )
    const box = container.firstElementChild as HTMLElement
    expect(box.style.height).toBe('152px')
    expect(box.style.minHeight).toMatch(/^0(px)?$/)
    expect(box.style.aspectRatio).toBe('')
  })
})
