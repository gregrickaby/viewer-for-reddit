// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FeedEmbed } from '@/components/islands/feed-embed'
import { useMarkPostOpen } from '@/components/islands/post-open'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function OpenPost() {
  useMarkPostOpen()
  return null
}

describe('FeedEmbed', () => {
  it('unloads its player when a post opens over the page', () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        disconnect() {}
        observe() {}
        unobserve() {}
      },
    )
    const tree = (open: boolean) => (
      <>
        <FeedEmbed
          cover={null}
          href="https://www.youtube.com/watch?v=abc"
          label="A clip"
          player={{ allow: '', sandbox: '', src: 'about:blank', title: 'A clip' }}
        />
        {open ? <OpenPost /> : null}
      </>
    )
    const view = render(tree(false))
    fireEvent.click(screen.getByRole('link', { name: 'Play video: A clip' }))
    expect(view.container.querySelector('iframe')).not.toBeNull()
    view.rerender(tree(true))
    expect(view.container.querySelector('iframe')).toBeNull()
  })
})
